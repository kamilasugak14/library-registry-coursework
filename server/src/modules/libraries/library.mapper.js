/**
 * Перетворення моделей бібліотек на об'єкти передачі даних (DTO) для API.
 * @module libraries/mapper
 */

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

/**
 * Формує команду встановлення пакета за шаблоном екосистеми.
 * @param {{installTemplate: string}|null} ecosystem
 * @param {string} packageName
 * @returns {string|null}
 */
export function buildInstallCommand(ecosystem, packageName) {
  if (!ecosystem?.installTemplate) return null;
  return ecosystem.installTemplate.replaceAll('{package}', packageName);
}

/**
 * @param {import('sequelize').Model} library модель з підключеними ecosystem, tags, owner
 * @param {{includePrivate?: boolean}} [options] includePrivate – службові поля для автора й адміністратора
 */
export function toLibraryDto(library, { includePrivate = false } = {}) {
  const plain = typeof library.get === 'function' ? library.get({ plain: true }) : library;
  const { ecosystem, owner } = plain;

  const dto = {
    id: plain.id,
    name: plain.name,
    packageName: plain.packageName,
    version: plain.version,
    description: plain.description,
    repositoryUrl: plain.repositoryUrl,
    license: plain.license,
    status: plain.status,
    isVerified: Boolean(plain.isVerified),
    ratingAvg: round2(plain.ratingAvg),
    reviewsCount: plain.reviewsCount ?? 0,
    ecosystem: ecosystem
      ? { id: ecosystem.id, name: ecosystem.name, packageManager: ecosystem.packageManager }
      : null,
    installCommand: buildInstallCommand(ecosystem, plain.packageName),
    tags: (plain.tags ?? []).map((tag) => tag.name).sort(),
    owner: owner ? { id: owner.id, displayName: owner.displayName } : null,
    publishedAt: plain.publishedAt ?? null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
  if (includePrivate) {
    dto.rejectionReason = plain.rejectionReason ?? null;
    dto.deletedAt = plain.deletedAt ?? null;
  }
  return dto;
}

/**
 * Значення полів, що підлягають модерації, у формі, придатній для порівняння.
 * @param {import('sequelize').Model} library
 */
export function toEditableFields(library) {
  return {
    name: library.name,
    packageName: library.packageName,
    version: library.version,
    ecosystemId: library.ecosystemId,
    license: library.license,
    repositoryUrl: library.repositoryUrl,
    description: library.description,
    tags: (library.tags ?? []).map((tag) => tag.name).sort(),
  };
}

export { round2 };
