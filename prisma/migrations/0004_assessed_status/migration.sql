-- Add the ASSESSED application stage (job scored against the Master CV).
ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'ASSESSED' AFTER 'DISCOVERED';
