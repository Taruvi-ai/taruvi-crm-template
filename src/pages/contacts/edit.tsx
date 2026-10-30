import { ContactForm } from "./ContactForm";

/**
 * Bulk edit of a contact's fields.
 *
 * Day-to-day editing happens inline on the record page; this route exists for changing
 * several fields at once and as the target of the row-level Edit action.
 */
export const ContactEdit = () => <ContactForm action="edit" />;
