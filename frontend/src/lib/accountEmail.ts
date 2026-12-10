/** Both sign-in and delivery must refer to one mailbox, without display names or address lists. */
export function validAccountEmail(email: string) {
    return email.length <= 254 && /^[^\s@,;:<>()"\\]+@[^\s@,;:<>()"\\]+\.[^\s@,;:<>()"\\]+$/u.test(email);
}
