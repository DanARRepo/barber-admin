PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_users` (
	`id` text PRIMARY KEY NOT NULL,
	`shop_id` text,
	`name` text NOT NULL,
	`email` text,
	`password_hash` text,
	`pin_hash` text,
	`role` text NOT NULL,
	`salary_type` text,
	`salary_value` real,
	FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_users`("id", "shop_id", "name", "email", "password_hash", "pin_hash", "role", "salary_type", "salary_value") SELECT "id", "shop_id", "name", "email", "password_hash", "pin_hash", "role", "salary_type", "salary_value" FROM `users`;--> statement-breakpoint
UPDATE `__new_users` SET `email` = NULL WHERE `role` = 'barber' AND `email` = `id` || '@cabelleros.com';--> statement-breakpoint
DROP TABLE `users`;--> statement-breakpoint
ALTER TABLE `__new_users` RENAME TO `users`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);
