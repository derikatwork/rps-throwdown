// After each database test file: delete the accounts it made (review DEV-10).
import { afterAll } from 'vitest';
import { deleteCreated } from './support.ts';

afterAll(deleteCreated);
