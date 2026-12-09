// Privacy approval remains false until the responsible party approves the notice.
export const CONTACT_PRIVACY_NOTICE_APPROVED = false;
export const CONTACT_NOTIFICATION_HANDLER_IMPLEMENTED = true;

export function getContactCapabilities() {
  return {
    notificationHandlerOperational: CONTACT_NOTIFICATION_HANDLER_IMPLEMENTED,
    privacyApproved: CONTACT_PRIVACY_NOTICE_APPROVED
  };
}
