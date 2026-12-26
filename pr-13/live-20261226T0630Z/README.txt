Plan PR 11, pull request #13: the builder's log of the answer to the review at b3248dd. Single test files, on the builder's host.
Each file is a run on the code as it was before the fix, with the new tests in place.

red-6-ended-token.log               review M1: a token that carries no end. 2 fail: its shape, and an ended token still being somebody's.
red-7-form-errors-not-announced.log review M3: the register form. 3 fail: nothing has the alert role for a taken email, a refused field
                                    is not announced and gets no focus, and the page has no line for "busy" yet.
red-8-password-bound-and-name.log   review M2 and L1: 3 fail: no bound on password work exists; a display name with a NUL reaches the
                                    database, which answers 22021; a name with a line break is let in.

After the fixes the same files pass here (66 tests without a database, 98 with one), and all 19 checks pass in CI at 113bd8b:
pr-13/ci-ci-51909053993-1 and pr-13/ci-guards-51909153844-1 on this branch.

No build, server or browser was started for this answer; the built-app tests ran in CI's build check.
Taken out before saving: the test tokens and test hashes that failing assertions printed. The secret-looking value left in is
the made-up one of the tests, which is in the repository.
