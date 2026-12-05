// Errors the services throw. The UI layer maps them to messages and HTTP statuses.

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

// The caller's role does not allow this action.
export class ForbiddenError extends AppError {
  constructor(message = "You are not allowed to do this.") {
    super("forbidden", message);
  }
}

// The record does not exist, or it is outside the caller's data scope (never revealed which).
export class NotFoundError extends AppError {
  constructor(message = "Not found.") {
    super("not_found", message);
  }
}

// The request is understood but breaks a rule. `code` identifies the rule.
export class ValidationError extends AppError {}
