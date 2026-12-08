import type { PrismaClient } from "../generated/prisma/client";
import type { EmailEnvironment } from "../config/email-env";
import type { GoogleReviewsEnvironment } from "../config/google-reviews-env";
import { createContactNotificationHandler } from "../modules/email/contact-notification-handler";
import { createBrevoAdapter, createResendAdapter } from "../modules/email/providers";
import { createGoogleReviewsSyncHandler } from "../modules/google-reviews/google-reviews-worker";
import { JobExecutionError, jobRegistry, type ContactNotificationPayload, type GoogleReviewsSyncPayload, type JobRegistry } from "../modules/jobs/job-contract";
import { workerLog } from "./logger";

export function createWorkerJobRegistry(
  prisma: PrismaClient,
  email: EmailEnvironment,
  google: GoogleReviewsEnvironment = { enabled: false, intervalHours: 24 }
): JobRegistry {
  if (email.enabled) {
    for (const provider of email.providerConfigurationIssues) {
      workerLog("error", "email_provider_configuration_invalid", {
        provider,
        code: "INVALID_PROVIDER_CREDENTIAL"
      });
    }
    if (!email.brevoApiKey) {
      workerLog("warn", "email_provider_not_configured", { provider: "BREVO", code: "PROVIDER_CREDENTIAL_MISSING" });
    }
    if (!email.resendApiKey) {
      workerLog("warn", "email_provider_not_configured", { provider: "RESEND", code: "PROVIDER_CREDENTIAL_MISSING" });
    }
    if (!email.brevoApiKey && !email.resendApiKey) {
      workerLog("error", "email_channel_without_provider", { code: "NO_PROVIDER_CREDENTIAL" });
    }
  }
  const providers = email.enabled
    ? {
        ...(email.brevoApiKey ? { BREVO: createBrevoAdapter({ apiKey: email.brevoApiKey, timeoutMs: email.providerTimeoutMs }) } : {}),
        ...(email.resendApiKey ? { RESEND: createResendAdapter({ apiKey: email.resendApiKey, timeoutMs: email.providerTimeoutMs }) } : {})
      }
    : null;
  const handleContactNotification = createContactNotificationHandler({ prisma, config: email, providers });
  const handleGoogleReviewsSync = createGoogleReviewsSyncHandler({ prisma, config: google });

  return {
    ...jobRegistry,
    CONTACT_NOTIFICATION: {
      ...jobRegistry.CONTACT_NOTIFICATION,
      enabled: true,
      handler: async (payload, context) => {
        try {
          return await handleContactNotification(payload as ContactNotificationPayload, context);
        } catch (error) {
          if (error instanceof JobExecutionError) throw error;
          throw new JobExecutionError("transient", "TRANSIENT_FAILURE");
        }
      }
    },
    GOOGLE_REVIEWS_SYNC: {
      ...jobRegistry.GOOGLE_REVIEWS_SYNC,
      enabled: google.enabled,
      handler: handleGoogleReviewsSync
        ? async (payload, context) => handleGoogleReviewsSync(payload as GoogleReviewsSyncPayload, context)
        : null
    }
  };
}
