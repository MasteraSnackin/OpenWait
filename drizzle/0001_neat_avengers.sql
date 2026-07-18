ALTER TABLE `care_cases` ADD `evidence_observation_json` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `evidence_gate_status` text DEFAULT 'not-assessed' NOT NULL;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `evidence_gate_approved_at` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `evidence_decline_reason` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `evidence_declined_at` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `clinician_assignee` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `clinician_assigned_at` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `medication_check_status` text DEFAULT 'not-recorded' NOT NULL;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `medication_adherence` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `medication_concern` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `medication_checked_at` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `contact_request_status` text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `contact_request_kind` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `contact_request_time_preference` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `contact_requested_at` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `access_preferences_status` text DEFAULT 'not-recorded' NOT NULL;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `support_mode_preference` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `interpreter_request` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `accessible_format_request` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `verification_channel_preference` text;--> statement-breakpoint
ALTER TABLE `care_cases` ADD `access_preferences_updated_at` text;