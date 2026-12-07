import { jobRegistry } from "../jobs/job-contract";

// Public intake stays closed until the notification handler and approved privacy
// notice are shipped together. Tests may inject capabilities into the adapter.
export const CONTACT_PRIVACY_NOTICE_APPROVED = false;

export function getContactCapabilities() {
  const notification = jobRegistry.CONTACT_NOTIFICATION;
  return {
    notificationHandlerOperational: notification.enabled && notification.handler !== null,
    privacyApproved: CONTACT_PRIVACY_NOTICE_APPROVED
  };
}
