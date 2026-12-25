# From a strain to your first grow

Open **Grow wizard** on the dashboard or under **Grows → Open wizard**. Each of the first two steps saves new entries when you continue. You can leave after either step and select your saved strain and stock later.

## 1. Choose a strain

Select an existing strain. The number in parentheses is its seed count. To add a strain, enter its name and optionally choose Autoflower or Photoperiod. Click **Save strain and continue**. You can add photos and further details under **Strains**.

## 2. Record seeds

Enter the number of seeds you have for a new strain. For an existing strain, check the count and select **Continue** or **Add more seeds**. Enter only the additional quantity. For example, enter two if you already have three and received two more. The new total is five.

To correct an existing batch, edit it under **Seeds**. You can set the quantity to zero.

## 3. Start the grow

Enter a name and start date. You need at least one recorded seed of this strain. Choose one option before clicking **Start grow**.

- **Deduct one seed** takes the count from five to four. The oldest recorded batch with seeds remaining is used first. Empty batches remain visible with a quantity of zero.
- **I will update Seeds myself** keeps the count at five. Open **Seeds**, edit the appropriate batch, reduce its quantity by one and save.

The wizard opens the active grow. Subsequent edits, status changes and deletion leave the count unchanged. To reverse a deduction, edit the batch under **Seeds**.

## Plan for later

Use **Grows → Plan only** to save a strain, name and date even without stock. Planning does not reserve a seed. The date alone does not start the grow.

When ready, open the grow, check the date, change the status to ongoing, choose how to handle stock and save. If the strain has no stock, add seeds under **Seeds** first and reopen the grow.

## API clients

For the first transition to `ongoing` on POST /grows or PATCH /grows/{id}, send `deduct_seed` as a boolean. Send true for automatic deduction or false for manual adjustment. Omit the field for planning and subsequent edits. Check `has_started` on the grow to identify a prior start. On HTTP 409, reload the grow and stock before retrying.

## Backdate journal entries and photos

Open **Journal → Add entry**. The date defaults to today or the grow start if it is in the future. Select the observation date for a late entry. The week updates immediately. If the grow started on March 1, March 1–7 is week 1 and March 8–14 is week 2.

You can save multiple entries per week. Use the pencil icon to change the date later. Photos stay attached to the entry and use its date in the PDF. Older entries keep their original week until you add a date.

API clients must send `entry_date` (YYYY-MM-DD) when creating a journal entry. The server calculates `week_number`. Send a new `entry_date` to change it.

[Explore collection records, provenance and research](workflow.md)
