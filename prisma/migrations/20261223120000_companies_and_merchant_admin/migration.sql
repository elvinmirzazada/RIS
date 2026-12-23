-- CreateTable
CREATE TABLE `Company` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Company_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable: new columns and the new role value; the column is nullable until existing merchants have a company
ALTER TABLE `Merchant` ADD COLUMN `companyId` VARCHAR(191) NULL;

ALTER TABLE `User` ADD COLUMN `companyId` VARCHAR(191) NULL,
    MODIFY `role` ENUM('OPERATOR', 'MERCHANT', 'ADMIN', 'MERCHANT_ADMIN') NOT NULL DEFAULT 'OPERATOR';

-- Data: one company per existing merchant, named after it, with the merchant's own id
INSERT INTO `Company` (`id`, `name`, `createdAt`, `updatedAt`)
SELECT `id`, `name`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3) FROM `Merchant`;

UPDATE `Merchant` SET `companyId` = `id` WHERE `companyId` IS NULL;

ALTER TABLE `Merchant` MODIFY `companyId` VARCHAR(191) NOT NULL;

-- DropIndex
DROP INDEX `Merchant_name_key` ON `Merchant`;

-- CreateIndex
CREATE UNIQUE INDEX `Merchant_companyId_name_key` ON `Merchant`(`companyId`, `name`);

-- CreateIndex
CREATE INDEX `User_companyId_idx` ON `User`(`companyId`);

-- AddForeignKey
ALTER TABLE `Merchant` ADD CONSTRAINT `Merchant_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `Company`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `Company`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
