export type FormState = { error?: string; ok?: string } | undefined;
export type FormAction = (previous: FormState, formData: FormData) => Promise<FormState>;
