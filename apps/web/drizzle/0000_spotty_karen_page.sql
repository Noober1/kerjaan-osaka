CREATE TABLE `buffer_settings` (
	`site` text PRIMARY KEY NOT NULL,
	`pct` text DEFAULT '{}' NOT NULL,
	`long_window_multiplier` real DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `manual_unassigned` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`site` text NOT NULL,
	`date` text NOT NULL,
	`room` text NOT NULL,
	`type` text,
	`guests` integer,
	`nights` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `manual_unassigned_site_date_room_unique` ON `manual_unassigned` (`site`,`date`,`room`);--> statement-breakpoint
CREATE TABLE `overrides` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`site` text NOT NULL,
	`date` text NOT NULL,
	`room` text NOT NULL,
	`guests` integer,
	`nights` integer,
	`cleaned` integer,
	`original` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `overrides_site_date_room_unique` ON `overrides` (`site`,`date`,`room`);--> statement-breakpoint
CREATE TABLE `sync_snapshots` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`site` text NOT NULL,
	`date` text NOT NULL,
	`rows` text NOT NULL,
	`unassigned` text NOT NULL,
	`duplicates` text NOT NULL,
	`synced_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `vendor_holidays` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`vendor` text NOT NULL,
	`date` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vendor_holidays_vendor_date_unique` ON `vendor_holidays` (`vendor`,`date`);