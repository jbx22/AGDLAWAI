ALTER TABLE users
    ADD COLUMN google_subject text CONSTRAINT users_google_subject_unique UNIQUE,
    ALTER COLUMN password_hash DROP NOT NULL,
    ALTER COLUMN password_salt DROP NOT NULL,
    ADD CONSTRAINT users_auth_method_check CHECK (
        (password_hash IS NOT NULL AND password_salt IS NOT NULL) OR
        (password_hash IS NULL AND password_salt IS NULL AND google_subject IS NOT NULL)
    );
