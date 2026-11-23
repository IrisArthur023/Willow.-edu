import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db, deriveTitleAndSnippet } from '../src/db.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const notesStorePath = path.resolve(__dirname, '../data/notes.json');

describe('Notes Backend Tests', () => {
  const user1 = 'test_user_notes_1';
  const user2 = 'test_user_notes_2';

  beforeEach(() => {
    // Clean up test users notes
    const notes = db.listNotes(user1, { trash: true }).concat(db.listNotes(user1));
    for (const n of notes) {
      db.permanentDeleteNote(user1, n.id);
    }
    const notes2 = db.listNotes(user2, { trash: true }).concat(db.listNotes(user2));
    for (const n of notes2) {
      db.permanentDeleteNote(user2, n.id);
    }
  });

  test('Title derivation and snippet extraction', () => {
    const text1 = '# Header 1\nSecond line with some notes content.';
    const res1 = deriveTitleAndSnippet(text1);
    assert.equal(res1.title, 'Header 1');
    assert.equal(res1.snippet, 'Second line with some notes content.');

    const text2 = '### Multiple hashes\nLine 2\nLine 3';
    const res2 = deriveTitleAndSnippet(text2);
    assert.equal(res2.title, 'Multiple hashes');
    assert.equal(res2.snippet, 'Line 2 Line 3');

    const empty = '';
    const resEmpty = deriveTitleAndSnippet(empty);
    assert.equal(resEmpty.title, 'Untitled');
    assert.equal(resEmpty.snippet, '');
  });

  test('Create and Read note for user', () => {
    const created = db.createNote(user1, {
      body: '# Biology 101\nMembranes and transport mechanisms',
      course_id: 'BIO101'
    });

    assert.ok(created.id);
    assert.equal(created.title, 'Biology 101');
    assert.equal(created.course_id, 'BIO101');
    assert.equal(created.snippet, 'Membranes and transport mechanisms');
    assert.equal(created.deleted_at, null);

    const fetched = db.getNote(user1, created.id);
    assert.ok(fetched);
    assert.equal(fetched.id, created.id);
    assert.equal(fetched.title, 'Biology 101');
  });

  test('Update note body, pinned and course', () => {
    const note = db.createNote(user1, {
      body: 'Initial thoughts',
      pinned: false
    });

    const updated = db.updateNote(user1, note.id, {
      body: '# Revised Title\nNew expanded thoughts here',
      pinned: true,
      course_id: 'ENG101'
    });

    assert.equal(updated.title, 'Revised Title');
    assert.equal(updated.pinned, true);
    assert.equal(updated.course_id, 'ENG101');
  });

  test('Soft delete and restore note', () => {
    const note = db.createNote(user1, { body: '# To be deleted\nBye' });
    const deleted = db.softDeleteNote(user1, note.id);
    assert.ok(deleted.deletedAt);

    // Should not appear in active list
    const activeNotes = db.listNotes(user1);
    assert.equal(activeNotes.some(n => n.id === note.id), false);

    // Should appear in trash list
    const trashNotes = db.listNotes(user1, { trash: true });
    assert.equal(trashNotes.some(n => n.id === note.id), true);

    // Restore note
    const restored = db.restoreNote(user1, note.id);
    assert.equal(restored.deleted_at, null);

    const activeAfterRestore = db.listNotes(user1);
    assert.equal(activeAfterRestore.some(n => n.id === note.id), true);
  });

  test('Search across body (case-insensitive)', () => {
    db.createNote(user1, { body: '# Quantum Physics\nWave-particle duality experiment' });
    db.createNote(user1, { body: '# Chemistry Lab\nTitration and acid base reactions' });

    const results = db.listNotes(user1, { q: 'wave-particle' });
    assert.equal(results.length, 1);
    assert.equal(results[0].title, 'Quantum Physics');

    const upperSearch = db.listNotes(user1, { q: 'TITRATION' });
    assert.equal(upperSearch.length, 1);
    assert.equal(upperSearch[0].title, 'Chemistry Lab');
  });

  test('Purge notes soft-deleted > 30 days ago when listing trash', () => {
    const noteOld = db.createNote(user1, { body: '# Very Old Note\nTrashed long ago' });
    db.softDeleteNote(user1, noteOld.id);

    // Set deletedAt to 35 days ago in notes.json
    const allNotes = JSON.parse(fs.readFileSync(notesStorePath, 'utf8'));
    const target = allNotes.find(n => n.id === noteOld.id);
    assert.ok(target);
    target.deletedAt = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString();
    fs.writeFileSync(notesStorePath, JSON.stringify(allNotes, null, 2), 'utf8');

    // Listing trash triggers 30-day purge
    const trash = db.listNotes(user1, { trash: true });
    assert.equal(trash.some(n => n.id === noteOld.id), false);

    // Verify it is purged from storage as well
    const reloaded = JSON.parse(fs.readFileSync(notesStorePath, 'utf8'));
    assert.equal(reloaded.some(n => n.id === noteOld.id), false);
  });

  test('Security: user cannot read, update, or delete another user note', () => {
    const user1Note = db.createNote(user1, { body: '# Secret User1 Note\nConfidential' });

    // User 2 cannot get user 1 note
    const fetchByUser2 = db.getNote(user2, user1Note.id);
    assert.equal(fetchByUser2, null);

    // User 2 cannot update user 1 note
    const updateByUser2 = db.updateNote(user2, user1Note.id, { body: 'Hacked!' });
    assert.equal(updateByUser2, null);

    // User 2 cannot soft delete user 1 note
    const deleteByUser2 = db.softDeleteNote(user2, user1Note.id);
    assert.equal(deleteByUser2, null);

    // User 2 cannot permanent delete user 1 note
    const permDeleteByUser2 = db.permanentDeleteNote(user2, user1Note.id);
    assert.equal(permDeleteByUser2, false);

    // Original note remains intact
    const original = db.getNote(user1, user1Note.id);
    assert.ok(original);
    assert.equal(original.title, 'Secret User1 Note');
  });

  test('Security: course_id or session_id belonging to another user is rejected', () => {
    const valid = db.validateCourseAndSession(user1, 'COURSE_ANY', null);
    assert.equal(valid, true);

    // Add session for user 2
    const s2 = db.addStudySession(user2, { subject: 'Bio', minutes: 30 });
    // User 1 trying to associate with user 2 session
    const invalidSession = db.validateCourseAndSession(user1, null, s2.id);
    assert.equal(invalidSession, false);
  });
});
