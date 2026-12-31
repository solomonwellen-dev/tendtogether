/** Who runs the app. The privacy, terms and support pages appear once both are set. */
export const operator = () => process.env.OPERATOR_NAME || "";
export const supportEmail = () => process.env.SUPPORT_EMAIL || "";
export const legalReady = () => !!operator() && !!supportEmail();
