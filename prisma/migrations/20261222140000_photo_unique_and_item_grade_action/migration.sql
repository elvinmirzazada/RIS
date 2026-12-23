
-- AlterTable
ALTER TABLE `Item` ADD COLUMN `gradeAction` TEXT NULL,
    ADD COLUMN `savedAt` DATETIME(3) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Photo_itemId_shotType_key` ON `Photo`(`itemId`, `shotType`);

