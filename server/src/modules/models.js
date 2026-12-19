import mongoose from 'mongoose';

const { Schema } = mongoose;
const ref = { type: Schema.Types.ObjectId, required: true };
const money = { type: Number, required: true, min: 0, validate: Number.isSafeInteger };
const choice = (values, defaultValue) => ({ type: String, enum: values, required: true, ...(defaultValue === undefined ? {} : { default: defaultValue }) });
const integer = { type: Number, min: 0, validate: Number.isSafeInteger, default: 0 };
const requiredText = { type: String, required: true };
const serviceDate = { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ };
const embedded = fields => new Schema(fields, { _id: false });
const itemSchema = embedded({
  offeringId: requiredText, variantId: { type: String, default: null },
  dishNameSnapshot: requiredText, variantNameSnapshot: { type: String, default: null },
  quantity: { type: Number, required: true, min: 1, max: 100, validate: Number.isSafeInteger },
  unitPricePaise: money, lineTotalPaise: { ...money, validate: [{ validator: Number.isSafeInteger }, { validator: function (v) { return v === this.quantity * this.unitPricePaise; } }] },
});
const items = { type: [itemSchema], required: true, validate: v => v.length > 0 && v.length <= 50 };
const revisionSnapshot = embedded({ items, totalPaise: money, at: { type: Date, required: true } });
const requestSchema = embedded({
  requestId: String, kind: choice(['EDIT', 'CANCEL']), state: choice(['OPEN', 'APPROVED', 'REJECTED']),
  items: { type: [itemSchema], default: undefined, required: function () { return this.kind === 'EDIT'; } },
  totalPaise: { type: Number, min: 0, validate: Number.isSafeInteger, required: function () { return this.kind === 'EDIT'; } }, instructions: String,
  reason: requiredText, requestedAt: { type: Date, required: true }, requestedBy: Schema.Types.ObjectId,
  resolvedAt: Date, resolvedBy: Schema.Types.ObjectId, resolutionReason: String, recordedAt: Date,
});
const variantSnapshot = embedded({ variantId: requiredText, variantName: requiredText, basePricePaise: money,
  adjustmentPaise: { type: Number, required: true, validate: Number.isSafeInteger },
  finalPricePaise: { ...money, validate: [{ validator: Number.isSafeInteger }, { validator: function (value) { return value === this.basePricePaise + this.adjustmentPaise; } }] } });
const offeringSchema = embedded({ offeringId: requiredText, name: requiredText, description: String,
  kind: choice(['COMBO', 'DISH']), pricePaise: { type: Number, min: 0, validate: Number.isSafeInteger, required: function () { return this.kind === 'COMBO'; } },
  allowedVariants: { type: [variantSnapshot], default: undefined, required: function () { return this.kind === 'DISH'; }, validate: value => !value || value.length > 0 } });
const schema = (fields) => new Schema(fields, { timestamps: true });
const userSchema = schema({
  name: String, email: { type: String, unique: true, lowercase: true, required: true },
  passwordHash: { type: String, select: false, required: true },
  role: { type: String, enum: ['OWNER', 'CUSTOMER'], required: true },
  active: { type: Boolean, default: true }, ledgerVersion: { type: Number, default: 0 },
});
userSchema.index({ role: 1 }, { unique: true, partialFilterExpression: { role: 'OWNER' } });
export const User = mongoose.model('User', userSchema);
export const Business = mongoose.model('Business', schema({
  singletonKey: { type: String, default: 'business', unique: true },
  ownerId: ref, businessName: { type: String, default: 'Meallie' },
  timezone: { type: String, default: 'Asia/Kolkata' },
  operatingDays: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] },
  billingCycle: choice(['WEEKLY', 'MONTHLY'], 'MONTHLY'),
  confirmationMode: choice(['AUTO', 'MANUAL'], 'MANUAL'), scheduleVersion: integer,
  inviteCodeHash: { type: String, select: false }, inviteCodeUpdatedAt: Date,
}));
export const MealSession = mongoose.model('MealSession', schema({
  name: { type: String, unique: true }, active: { type: Boolean, default: true },
  startTime: String, defaultCutoffTime: String, endTime: String,
}));
export const Variant = mongoose.model('MealVariant', schema({
  name: { type: String, unique: true }, active: { type: Boolean, default: true },
  basePricePaise: money,
}));
const menuSchema = schema({
  serviceDate, mealSessionId: ref, state: choice(['DRAFT', 'PUBLISHED', 'CLOSED'], 'DRAFT'),
  opensAt: { type: Date, required: true }, cutoffAt: { type: Date, required: true }, closesAt: { type: Date, required: true },
  manualOrderingOverride: choice(['DEFAULT', 'OPEN', 'CLOSED'], 'DEFAULT'),
  revision: integer, offerings: { type: [offeringSchema], validate: v => v.length > 0 },
});
menuSchema.index({ serviceDate: 1, mealSessionId: 1 }, { unique: true });
export const Menu = mongoose.model('Menu', menuSchema);
const orderSchema = schema({
  customerId: ref, menuId: ref, mealSessionId: ref, sessionNameSnapshot: String,
  serviceDate, items, totalPaise: money, instructions: String,
  status: choice(['PLACED', 'CONFIRMED', 'FULFILLED', 'CANCELLED', 'REJECTED']), createdById: ref, source: choice(['OWNER', 'CUSTOMER']), acknowledgement: choice(['PENDING', 'ACCEPTED', 'REJECTED', 'NOT_REQUIRED']),
  revision: integer, fulfilledAt: Date, billId: { type: Schema.Types.ObjectId, default: null },
  statusHistory: [embedded({ from: { type: String, enum: ['PLACED', 'CONFIRMED', 'FULFILLED', 'CANCELLED', 'REJECTED'] }, to: choice(['PLACED', 'CONFIRMED', 'FULFILLED', 'CANCELLED', 'REJECTED']), actorId: ref, at: { type: Date, required: true }, reason: String })],
  revisionHistory: [revisionSnapshot], changeRequest: requestSchema, changeRequestHistory: [requestSchema],
});
orderSchema.pre('validate', function () {
  if (this.items?.length && this.totalPaise !== this.items.reduce((sum, item) => sum + item.lineTotalPaise, 0)) this.invalidate('totalPaise', 'Order total must equal item charges.');
});
orderSchema.index({ customerId: 1, serviceDate: -1, createdAt: -1, _id: -1 });
orderSchema.index({ customerId: 1, billId: 1, status: 1, serviceDate: 1 });
orderSchema.index({ customerId: 1, serviceDate: 1, mealSessionId: 1 }, { unique: true });
orderSchema.index({ serviceDate: 1, mealSessionId: 1, status: 1 });
export const Order = mongoose.model('Order', orderSchema);
const billSchema = schema({
  customerId: ref, periodStart: serviceDate, periodEndExclusive: serviceDate, timezone: requiredText, cycle: choice(['WEEKLY', 'MONTHLY']),
  generatedAt: { type: Date, required: true }, generatedBy: ref, orderLines: [embedded({ orderId: requiredText, serviceDate, sessionName: requiredText, items, orderTotalPaise: money, priorPeriod: Boolean })], chargeTotalPaise: money,
  openingOutstandingPaise: money, state: choice(['FINALIZED'], 'FINALIZED'),
});
billSchema.pre('validate', function () {
  if (this.orderLines?.length && this.chargeTotalPaise !== this.orderLines.reduce((sum, line) => sum + line.orderTotalPaise, 0)) this.invalidate('chargeTotalPaise', 'Bill total must equal assigned order charges.');
});
billSchema.index({ customerId: 1, periodStart: 1, periodEndExclusive: 1 }, { unique: true });
export const Bill = mongoose.model('Bill', billSchema);
const paymentSchema = schema({
  customerId: ref, billId: ref, amountPaise: { ...money, min: 1 }, method: choice(['CASH', 'UPI']),
  reference: { type: String, required: function () { return this.method === 'UPI'; } }, idempotencyKey: String,
  submittedById: ref, paidAt: { type: Date, required: true }, recordedAt: { type: Date, required: true }, state: choice(['PENDING', 'VERIFIED', 'REJECTED']), verifiedBy: Schema.Types.ObjectId,
  verifiedAt: Date, rejectionReason: String,
});
paymentSchema.index({ billId: 1, state: 1 });
paymentSchema.index({ submittedById: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });
export const Payment = mongoose.model('Payment', paymentSchema);
export const Adjustment = mongoose.model('Adjustment', schema({
  orderId: ref, customerId: ref, billId: Schema.Types.ObjectId, reason: String, requestedBy: ref,
  state: choice(['OPEN', 'APPROVED', 'REJECTED'], 'OPEN'), signedAmountPaise: { type: Number, default: 0, max: 0, validate: Number.isSafeInteger },
  resolutionReason: String, resolvedBy: Schema.Types.ObjectId, resolvedAt: Date,
}).index({ orderId: 1, state: 1 }, { unique: true, partialFilterExpression: { state: 'OPEN' } }));
