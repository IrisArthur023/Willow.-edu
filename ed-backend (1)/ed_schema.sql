-- Ed (Study Buddy) — PostgreSQL schema v1
-- Conventions: bigint identity PKs, uuid for users (matches auth provider's user id),
-- text + CHECK instead of enum types (easier to migrate), all timestamps timestamptz (UTC).

-- ───────────────────────── users ─────────────────────────
CREATE TABLE users (
    id            uuid PRIMARY KEY,                 -- = auth provider's user id (e.g. Supabase auth uid)
    email         text NOT NULL UNIQUE,
    display_name  text,
    role          text NOT NULL DEFAULT 'student' CHECK (role IN ('student','teacher')),
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- Optional per-user FSRS parameters (21 weights for FSRS-6) once enough reviews exist to optimize.
CREATE TABLE user_fsrs_params (
    user_id     uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    parameters  double precision[] NOT NULL CHECK (array_length(parameters,1) = 21),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

-- ───────────────────────── decks & topics ─────────────────────────
CREATE TABLE decks (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name        text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    subject     text,                                -- e.g. "Biology" (Phase 2 tagging)
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX decks_user_idx ON decks(user_id);

-- Topics are per-deck labels used for weak-area detection ("Cell respiration", "Mitosis").
CREATE TABLE topics (
    id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    deck_id  bigint NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    name     text NOT NULL,
    UNIQUE (deck_id, name)
);

-- ───────────────────────── sources ─────────────────────────
-- Where cards came from. raw_text is NULLABLE: default is to keep metadata only and discard the
-- uploaded text after generation (lower copyright/storage risk). Set it only if you need regeneration.
CREATE TABLE sources (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind        text NOT NULL CHECK (kind IN ('pasted_text','pdf','pptx','image','wikipedia','topic_prompt')),
    title       text,                                -- filename or article title
    url         text,                                -- e.g. Wikipedia article URL (for CC BY-SA attribution)
    license     text,                                -- e.g. 'CC BY-SA 4.0', 'user-provided'
    raw_text    text,
    char_count  integer,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sources_user_idx ON sources(user_id);

-- ───────────────────────── cards ─────────────────────────
CREATE TABLE cards (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    deck_id     bigint NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    source_id   bigint REFERENCES sources(id) ON DELETE SET NULL,
    topic_id    bigint REFERENCES topics(id) ON DELETE SET NULL,

    card_type   text NOT NULL DEFAULT 'basic' CHECK (card_type IN ('basic','cloze','multiple_choice')),
    front       text NOT NULL,                       -- question / cloze text
    back        text NOT NULL,                       -- answer / explanation
    choices     jsonb,                               -- multiple_choice only: ["A","B","C","D"]
    correct_idx smallint,                            -- multiple_choice only

    origin      text NOT NULL DEFAULT 'ai' CHECK (origin IN ('ai','manual','practice')),
    status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','suspended')),
                                                     -- draft = awaiting student review; only 'active' is studied

    -- FSRS scheduling state (mirrors py-fsrs Card). Columns, not a JSON blob, so we can query/index them.
    fsrs_state       smallint NOT NULL DEFAULT 1 CHECK (fsrs_state IN (1,2,3)),  -- 1 Learning, 2 Review, 3 Relearning
    fsrs_step        smallint,
    stability        double precision,
    difficulty       double precision,
    due              timestamptz NOT NULL DEFAULT now(),
    last_review      timestamptz,

    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),

    CHECK (card_type <> 'multiple_choice' OR (choices IS NOT NULL AND correct_idx IS NOT NULL))
);
CREATE INDEX cards_due_idx    ON cards(deck_id, status, due);   -- the "what's due now" query
CREATE INDEX cards_topic_idx  ON cards(topic_id);

-- ───────────────────────── reviews ─────────────────────────
-- One row per graded answer. Also the training data for py-fsrs's optional Optimizer.
CREATE TABLE reviews (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    card_id      bigint NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    user_id      uuid   NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- denormalized for fast streak/stats
    rating       smallint NOT NULL CHECK (rating BETWEEN 1 AND 4),        -- 1 Again, 2 Hard, 3 Good, 4 Easy
    reviewed_at  timestamptz NOT NULL DEFAULT now(),
    duration_ms  integer
);
CREATE INDEX reviews_card_idx ON reviews(card_id);
CREATE INDEX reviews_user_time_idx ON reviews(user_id, reviewed_at);

-- ───────────────────────── generation_jobs ─────────────────────────
-- Audit trail for LLM calls: which provider/model made which cards (useful when comparing free LLMs).
CREATE TABLE generation_jobs (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    deck_id          bigint NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    source_id        bigint REFERENCES sources(id) ON DELETE SET NULL,
    purpose          text NOT NULL DEFAULT 'initial' CHECK (purpose IN ('initial','quiz','practice')),
    provider         text NOT NULL,                  -- 'anthropic' | 'groq' | 'gemini' | 'ollama' ...
    model            text NOT NULL,
    cards_requested  integer,
    cards_created    integer NOT NULL DEFAULT 0,
    status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','failed')),
    error            text,
    created_at       timestamptz NOT NULL DEFAULT now()
);

-- ───────────────────────── Phase 4 (only if you build the teacher side) ─────────────────────────
-- CREATE TABLE classes (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
--                       teacher_id uuid NOT NULL REFERENCES users(id), name text NOT NULL, join_code text UNIQUE);
-- CREATE TABLE class_members (class_id bigint REFERENCES classes(id) ON DELETE CASCADE,
--                             student_id uuid REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (class_id, student_id));
-- CREATE TABLE class_decks (class_id bigint REFERENCES classes(id) ON DELETE CASCADE,
--                           deck_id bigint REFERENCES decks(id) ON DELETE CASCADE, PRIMARY KEY (class_id, deck_id));
