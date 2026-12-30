-- Whether a plan is made as soon as the transcript is done, without being asked for again.
ALTER TABLE transcripts ADD COLUMN then_plan BOOLEAN NOT NULL DEFAULT false;
