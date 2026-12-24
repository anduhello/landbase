ALTER TABLE `apps` ADD `survey` text;--> statement-breakpoint
ALTER TABLE `apps` ADD `policies` text;--> statement-breakpoint
ALTER TABLE `releases` ADD `delivery` text;--> statement-breakpoint
ALTER TABLE `releases` ADD `report_token` text;--> statement-breakpoint
CREATE UNIQUE INDEX `releases_report_token_unique` ON `releases` (`report_token`);