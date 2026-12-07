/**
 * Бізнес-логіка автентифікації: реєстрація, вхід, вихід, відновлення пароля.
 * @module auth/AuthManager
 */
import { createHash, randomBytes } from 'node:crypto';
import { ConflictError, ForbiddenError, UnauthorizedError, ValidationError } from '../../common/errors.js';
import { toUserDto } from '../../common/http.js';

const sha256 = (value) => createHash('sha256').update(value).digest('hex');

export class AuthManager {
  /**
   * @param {object} deps
   * @param {import('../users/UserRepository.js').UserRepository} deps.userRepository
   * @param {import('./PasswordResetRepository.js').PasswordResetRepository} deps.resetRepository
   * @param {import('./PasswordHasher.js').PasswordHasher} deps.passwordHasher
   * @param {import('./TokenService.js').TokenService} deps.tokenService
   * @param {import('../../integrations/MailClient.js').MailClient} deps.mailClient
   * @param {import('../admin/AuditLogger.js').AuditLogger} deps.auditLogger
   * @param {import('sequelize').Sequelize} deps.sequelize
   * @param {object} deps.config
   */
  constructor({
    userRepository,
    resetRepository,
    passwordHasher,
    tokenService,
    mailClient,
    auditLogger,
    sequelize,
    config,
  }) {
    this.users = userRepository;
    this.resets = resetRepository;
    this.hasher = passwordHasher;
    this.tokens = tokenService;
    this.mail = mailClient;
    this.audit = auditLogger;
    this.sequelize = sequelize;
    this.config = config;
  }

  /**
   * Реєструє нового користувача з роллю user.
   * @param {{ip: string}} actor
   * @param {{email: string, displayName: string, password: string}} data
   */
  async register(actor, { email, displayName, password }) {
    const normalizedEmail = email.trim().toLowerCase();
    if (await this.users.findByEmail(normalizedEmail)) {
      throw new ConflictError('Користувач з такою електронною поштою вже зареєстрований');
    }
    const passwordHash = await this.hasher.hash(password);
    const user = await this.users.create({
      email: normalizedEmail,
      displayName: displayName.trim(),
      passwordHash,
    });
    await this.audit.log({
      userId: user.id,
      action: 'auth.register',
      entityType: 'user',
      entityId: user.id,
      ip: actor.ip,
    });
    return toUserDto(user);
  }

  /**
   * Перевіряє облікові дані та видає JWT.
   * Повідомлення про помилку однакове для неіснуючого e-mail і хибного пароля.
   * @param {{ip: string}} actor
   * @param {{email: string, password: string, remember?: boolean}} credentials
   */
  async login(actor, { email, password, remember = false }) {
    const user = await this.users.findByEmail(email.trim().toLowerCase(), { withPassword: true });
    const hash = user ? user.passwordHash : await this.hasher.getDummyHash();
    const isValid = await this.hasher.compare(password, hash);

    if (!user || !isValid) {
      await this.audit.log({
        userId: user?.id ?? null,
        action: 'auth.login_failed',
        details: { email: email.trim().toLowerCase() },
        ip: actor.ip,
      });
      throw new UnauthorizedError('Невірна електронна пошта або пароль');
    }
    if (user.isBlocked) {
      throw new ForbiddenError('Обліковий запис заблоковано адміністратором');
    }

    await user.update({ lastLoginAt: new Date() });
    await this.audit.log({
      userId: user.id,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
      ip: actor.ip,
    });
    const { token, expiresIn } = this.tokens.issue(user, { remember });
    return { token, expiresIn, user: toUserDto(user) };
  }

  /**
   * Завершує сесію: збільшення tokenVersion робить недійсними всі видані токени.
   * @param {{id: number, ip: string}} actor
   */
  async logout(actor) {
    const user = await this.users.findById(actor.id);
    await user.update({ tokenVersion: user.tokenVersion + 1 });
    await this.audit.log({
      userId: user.id,
      action: 'auth.logout',
      entityType: 'user',
      entityId: user.id,
      ip: actor.ip,
    });
  }

  /**
   * Створює одноразовий токен відновлення та надсилає посилання на пошту.
   * Відповідь не залежить від того, чи існує акаунт (захист від перебору адрес).
   * @param {{ip: string}} actor
   * @param {{email: string}} data
   */
  async requestPasswordReset(actor, { email }) {
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    if (!user || user.isBlocked) return;

    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.config.resetTokenTtlHours * 60 * 60 * 1000);
    await this.resets.invalidateForUser(user.id);
    await this.resets.create({ userId: user.id, tokenHash: sha256(token), expiresAt });

    const link = `${this.config.clientUrl}/reset-password?token=${token}`;
    await this.mail.send({
      to: user.email,
      subject: 'Відновлення пароля – Реєстр програмних бібліотек',
      text: [
        `Вітаємо, ${user.displayName}!`,
        '',
        'Ми отримали запит на відновлення пароля. Щоб встановити новий пароль, перейдіть за посиланням:',
        link,
        '',
        `Посилання дійсне ${this.config.resetTokenTtlHours} год. Якщо ви не надсилали запит, просто проігноруйте цей лист.`,
      ].join('\n'),
    });
    await this.audit.log({
      userId: user.id,
      action: 'auth.password_reset_requested',
      entityType: 'user',
      entityId: user.id,
      ip: actor.ip,
    });
  }

  /**
   * Встановлює новий пароль за токеном відновлення.
   * @param {{ip: string}} actor
   * @param {{token: string, password: string}} data
   */
  async resetPassword(actor, { token, password }) {
    const record = await this.resets.findValid(sha256(token));
    if (!record) {
      throw new ValidationError('Посилання для відновлення недійсне або термін його дії минув');
    }
    const user = await this.users.findById(record.userId);
    const passwordHash = await this.hasher.hash(password);

    await this.sequelize.transaction(async (transaction) => {
      await user.update({ passwordHash, tokenVersion: user.tokenVersion + 1 }, { transaction });
      await record.update({ usedAt: new Date() }, { transaction });
    });
    await this.audit.log({
      userId: user.id,
      action: 'auth.password_reset',
      entityType: 'user',
      entityId: user.id,
      ip: actor.ip,
    });
  }
}
