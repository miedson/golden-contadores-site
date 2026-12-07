// Privacy approval remains false until the responsible party approves the notice.
export const CONTACT_PRIVACY_NOTICE_APPROVED = false;
export const CONTACT_NOTIFICATION_HANDLER_IMPLEMENTED = true;

export function getContactCapabilities(environment: Record<string, string | undefined> = process.env) {
  return {
    notificationHandlerOperational: CONTACT_NOTIFICATION_HANDLER_IMPLEMENTED,
    notificationChannelConfigured: environment.CONTACT_NOTIFICATION_CHANNEL_CONFIGURED === "true",
    privacyApproved: CONTACT_PRIVACY_NOTICE_APPROVED
  };
}
