// Small checks for the Settings forms. They give a quick message before anything is sent to the server.
// The backend checks everything again, so these are only for a friendlier screen.
// Each one returns an error sentence, or '' when everything is fine.

export function businessFormError(form) {
  if (!form.businessName.trim()) return 'Business name is required.'
  return ''
}

export function profileFormError(name) {
  if (!name.trim()) return 'Display name is required.'
  if (name.trim().length > 100) return 'Display name must be 100 characters or fewer.'
  return ''
}

export function passwordFormError({ current, next, confirm }) {
  if (!current) return 'Enter your current password.'
  if (next.length < 8) return 'The new password must be at least 8 characters.'
  if (next.length > 72) return 'The new password must be 72 characters or fewer.'
  if (next === current) return 'The new password must be different from the current one.'
  if (next !== confirm) return 'The new password and the confirmation do not match.'
  return ''
}
