CREATE TABLE `distribution_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`mode` text NOT NULL,
	`items_json` text NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `distribution_templates_updated_at_idx` ON `distribution_templates` (`updated_at`);--> statement-breakpoint
CREATE INDEX `distribution_templates_user_updated_idx` ON `distribution_templates` (`user_id`,`updated_at`);--> statement-breakpoint
ALTER TABLE `transactions` ADD `installment_group_id` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `installment_number` integer;--> statement-breakpoint
ALTER TABLE `transactions` ADD `installment_total` integer;--> statement-breakpoint
ALTER TABLE `transactions` ADD `created_at` integer;--> statement-breakpoint
ALTER TABLE `transactions` ADD `edit_history_json` text;