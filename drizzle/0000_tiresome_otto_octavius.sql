CREATE TABLE `cuts_log` (
	`id` text PRIMARY KEY NOT NULL,
	`shop_id` text,
	`barber_id` text,
	`service_id` text,
	`payment_method` text,
	`price_charged` real NOT NULL,
	`barber_earnings` real NOT NULL,
	`admin_earnings` real NOT NULL,
	`created_at` integer,
	FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`barber_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_cuts_shop` ON `cuts_log` (`shop_id`);--> statement-breakpoint
CREATE INDEX `idx_cuts_barber` ON `cuts_log` (`barber_id`);--> statement-breakpoint
CREATE INDEX `idx_cuts_created` ON `cuts_log` (`created_at`);--> statement-breakpoint
CREATE TABLE `services` (
	`id` text PRIMARY KEY NOT NULL,
	`shop_id` text,
	`name` text NOT NULL,
	`description` text,
	`duration_mins` integer,
	`price` real NOT NULL,
	FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `shops` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`created_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shops_slug_unique` ON `shops` (`slug`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`shop_id` text,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`password_hash` text,
	`pin_hash` text,
	`role` text NOT NULL,
	`salary_type` text,
	`salary_value` real,
	FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);