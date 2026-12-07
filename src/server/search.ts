// Text typed by a person, made safe for a "contains" filter: the characters
// that mean "anything" to the database are matched as themselves.
export const likeText = (value: string) => value.replace(/[\\%_]/g, "\\$&");
