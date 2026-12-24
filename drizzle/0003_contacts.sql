CREATE TABLE `inquiries` (
	`id` text PRIMARY KEY NOT NULL,
	`app_id` text NOT NULL,
	`contact` text NOT NULL,
	`email` text NOT NULL,
	`country` text NOT NULL,
	`model` text NOT NULL,
	`question` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`app_id`) REFERENCES `apps`(`id`) ON UPDATE no action ON DELETE cascade
);
