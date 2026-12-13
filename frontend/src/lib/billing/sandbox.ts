// Only explicitly designated QA accounts can exercise settlement with test funds.
export function sandboxAccount(userId: string) {
    return Boolean(userId && process.env.MOYASAR_SECRET_KEY?.trim().startsWith("sk_test_") &&
        process.env.AGD_MOYASAR_TEST_USER_IDS?.split(",").some(id => id.trim() === userId));
}
