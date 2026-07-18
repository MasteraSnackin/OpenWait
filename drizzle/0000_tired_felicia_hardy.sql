CREATE TABLE `care_cases` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_email` text NOT NULL,
	`responsible_service` text NOT NULL,
	`operational_status` text NOT NULL,
	`continuity_preference` text NOT NULL,
	`contact_mode` text NOT NULL,
	`checked_in_at` text,
	`delay_minutes` integer,
	`review_started_at` text,
	`completed_at` text,
	`response_window_start` text NOT NULL,
	`response_window_end` text NOT NULL,
	`selected_signal` text,
	`evidence_status` text NOT NULL,
	`clinical_urgency` text,
	`human_review_status` text NOT NULL,
	`human_review_reason` text,
	`human_review_requested_at` text,
	`human_review_acknowledged_at` text,
	`human_review_resolved_at` text,
	`last_command_id` text,
	`version` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `care_cases_patient_email_idx` ON `care_cases` (`patient_email`);--> statement-breakpoint
CREATE INDEX `care_cases_operational_status_idx` ON `care_cases` (`operational_status`);--> statement-breakpoint
CREATE TABLE `case_audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`case_version` integer NOT NULL,
	`actor_role` text NOT NULL,
	`actor_email` text NOT NULL,
	`command` text NOT NULL,
	`request_fingerprint` text NOT NULL,
	`idempotency_key` text NOT NULL,
	`payload_json` text NOT NULL,
	`before_json` text NOT NULL,
	`after_json` text NOT NULL,
	`occurred_at` text NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `care_cases`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `case_audit_events_case_version_uidx` ON `case_audit_events` (`case_id`,`case_version`);--> statement-breakpoint
CREATE UNIQUE INDEX `case_audit_events_idempotency_uidx` ON `case_audit_events` (`case_id`,`idempotency_key`);--> statement-breakpoint
CREATE INDEX `case_audit_events_case_time_idx` ON `case_audit_events` (`case_id`,`occurred_at`);