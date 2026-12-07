/**
 * Перевірка URL репозиторіїв через GitHub REST API.
 *
 * Для посилань виду https://github.com/{owner}/{repo} виконується HEAD-запит
 * до https://api.github.com/repos/{owner}/{repo}. Відповідь 200 означає, що
 * репозиторій існує та є публічним, 404 – що його немає або він приватний.
 * Збій мережі чи вичерпання ліміту запитів не блокують користувача: запис
 * зберігається без позначки верифікації (graceful degradation).
 * @module integrations/GitHubVerifier
 */

/** @typedef {'ok'|'not_found'|'unavailable'|'not_github'|'skipped'} VerificationStatus */

export class GitHubVerifier {
  /**
   * @param {object} options
   * @param {boolean} options.enabled чи виконувати мережеві запити
   * @param {string} [options.token] токен GitHub для збільшення ліміту запитів
   * @param {number} [options.timeoutMs] тайм-аут запиту
   * @param {typeof fetch} [options.fetchImpl] реалізація fetch (підміняється у тестах)
   * @param {import('winston').Logger} [options.logger]
   */
  constructor({ enabled, token, timeoutMs = 5000, fetchImpl = globalThis.fetch, logger }) {
    this.enabled = enabled;
    this.token = token;
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl;
    this.logger = logger;
  }

  /**
   * Виділяє власника та назву репозиторію з URL GitHub.
   * @param {string} url
   * @returns {{owner: string, repo: string}|null}
   */
  static parse(url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return null;
    }
    if (!['github.com', 'www.github.com'].includes(parsed.hostname.toLowerCase())) return null;
    const [owner, repo] = parsed.pathname.split('/').filter(Boolean);
    if (!owner || !repo) return null;
    return { owner, repo: repo.replace(/\.git$/i, '') };
  }

  /**
   * Перевіряє доступність репозиторію.
   * @param {string} url URL репозиторію
   * @returns {Promise<{status: VerificationStatus, verified: boolean}>}
   */
  async verify(url) {
    const target = GitHubVerifier.parse(url);
    if (!target) return { status: 'not_github', verified: false };
    if (!this.enabled) return { status: 'skipped', verified: false };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const headers = { 'User-Agent': 'library-registry', Accept: 'application/vnd.github+json' };
      if (this.token) headers.Authorization = `Bearer ${this.token}`;
      const response = await this.fetchImpl(
        `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`,
        { method: 'HEAD', headers, signal: controller.signal },
      );
      if (response.status === 200) return { status: 'ok', verified: true };
      if (response.status === 404) return { status: 'not_found', verified: false };
      this.logger?.warn('GitHub API повернув неочікуваний статус', { status: response.status });
      return { status: 'unavailable', verified: false };
    } catch (error) {
      this.logger?.warn('GitHub API недоступний', { message: error.message });
      return { status: 'unavailable', verified: false };
    } finally {
      clearTimeout(timer);
    }
  }
}
