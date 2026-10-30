import { ContactForm } from "./ContactForm";

/**
 * Create a contact. Fields are rendered from `field_definitions` exactly as on
 * the record page — see `ContactForm`.
 */
export const ContactCreate = () => <ContactForm action="create" />;
