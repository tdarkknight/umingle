export type FormState = {
  errors?: Record<string, string>;
  /** Non-field message shown above the submit button. */
  message?: string;
  success?: boolean;
  /** Echoed (non-secret) values so the form keeps what the user typed. */
  values?: Record<string, string>;
};

export const initialFormState: FormState = {};
