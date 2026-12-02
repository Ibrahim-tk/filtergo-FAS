/** "Other": invoices and bills that belong to no franchise (layout E's last franchise menu entry). */
export const OTHER_FRANCHISE_ID = 'other';

export const isOtherFranchise = (id: string | undefined) => id === OTHER_FRANCHISE_ID;

/** Second line under "Other" in the franchise menu and the page header. */
export const OTHER_SUBTITLE = 'Invoices not linked to a franchise';
