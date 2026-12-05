export function NewPasswordFields() {
  return (
    <>
      <div>
        <label htmlFor="newPassword" className="field-label">
          New password
        </label>
        <input
          id="newPassword"
          name="newPassword"
          type="password"
          className="field-input"
          autoComplete="new-password"
          minLength={10}
          required
          aria-describedby="password-rule"
        />
        <p id="password-rule" className="mt-1 text-sm text-steel-600">
          At least 10 characters.
        </p>
      </div>
      <div>
        <label htmlFor="confirmPassword" className="field-label">
          New password again
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          className="field-input"
          autoComplete="new-password"
          minLength={10}
          required
        />
      </div>
    </>
  );
}
