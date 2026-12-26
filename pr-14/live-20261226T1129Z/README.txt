Plan PR 12, pull request #14: the builder's log of the answer to the review at 759048a.
No build and no browser: single test files at the lowest priority against the local database, at a load of 2 to 4.

red-1-status-owner-stock-read-before-the-write.log
    Review, Low 3. The three new tests of src/server/data/cart.test.ts change a product's stock, its status or its
    shop's owner after the request was let in and just before the write. Run on cart.ts as it was at 759048a, where
    they were read before the write: all three fail, the cart was written with 5.
red-2-focus-after-remove-and-after-the-last-add.log
    Review, M2. The new tests of src/features/cart/controls.test.tsx, run on LineControls.tsx and AddToCart.tsx as
    they were at 759048a: the focus is on <body> after a line is removed and after an add takes the last room.
    The third test of that run passes on both versions: it holds that nothing moves when nothing was removed.
red-3-the-four-planted-cases.log
    Review, M1. Each of the four new cases of evals/planted/, with its defect in place, and the line its check
    fails on. "exits 1" is the check failing, which is what a planted case has to do.

Green: the same files on the code of the answer, in CI, under pr-14/ci-ci-* and pr-14/ci-guards-* for the head.
On this host with the answer's code: cart.test.ts 32 passed, the matrix 72, controls.test.tsx 16, CartView.test.tsx 14.
