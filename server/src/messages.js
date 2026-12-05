// Return codes of the Milestone 2 procedures (Table 3.1) turned into messages that name the
// problem in the user's words and say how to fix it. Never a raw SQL error or a bare code.

const GENERIC = {
  0: 'Done.',
  [-1]: 'Some of the details are missing or not valid. Check the form and try again.',
  [-2]: 'This already exists. Choose a different value.',
  [-3]: 'You are not allowed to do this.',
  [-4]: 'This can no longer be done because of its current status.',
  [-5]: 'This business does not deliver to your active address. Change your active address or choose another business.',
  [-6]: 'You can order at most 10 of one product. Lower the quantity.',
  [-7]: 'This payment cannot be made. Choose another payment method.',
  [-8]: 'No rider is available in your zone right now. Try again in a few minutes.',
  [-9]: 'There is nothing to process yet.',
};

// Per-action wording. Keys are action names used by the routes.
const ACTIONS = {
  register: {
    0: 'Your account is ready. You can sign in now.',
    [-1]: 'Some details are missing or not valid: fill in first name, last name, username, password and e-mail; the phone must have 11 digits and the birth date cannot be in the future.',
    [-2]: 'This username or e-mail is already taken. Choose another username or sign in instead.',
  },
  riderRegister: {
    0: 'Your rider account is ready. You can sign in now.',
    [-1]: 'Some details are missing or not valid: fill in your personal details, vehicle type, plate number, license number and zone. The phone must have 11 digits.',
    [-2]: 'This username, e-mail, plate number or license number is already registered. Check your details or sign in instead.',
  },
  changePassword: {
    0: 'Your password was changed.',
    [-1]: 'The password could not be changed: check your current password, and make sure the two new passwords match and differ from the old one.',
  },
  createAdmin: {
    0: 'The new admin account was created.',
    [-1]: 'Some details are not valid. A Zone Admin needs a zone, a Super Admin must not have one, and the phone must have 11 digits.',
    [-2]: 'This username or e-mail is already taken. Choose another one.',
    [-3]: 'Only a Super Admin can create admins.',
  },
  approve: {
    0: 'The business is approved and now appears in the city.',
    [-1]: 'This business no longer exists. Refresh the list.',
    [-3]: 'This business is outside your zone, so you cannot review it.',
    [-4]: 'This business is no longer pending. Refresh the list to see its current status.',
  },
  reject: {
    0: 'The business was rejected. Its partner can register it again.',
    [-1]: 'This business no longer exists. Refresh the list.',
    [-3]: 'This business is outside your zone, so you cannot review it.',
    [-4]: 'This business is no longer pending. Refresh the list to see its current status.',
  },
  suspend: {
    0: 'The business is suspended. Its open orders were cancelled and refunded.',
    [-1]: 'Write a reason for the suspension.',
    [-3]: 'This business is outside your zone, so you cannot suspend it.',
    [-4]: 'Only an Active business can be suspended.',
  },
  reinstate: {
    0: 'The business is active again. Its partner can now re-enable its products.',
    [-1]: 'This business no longer exists. Refresh the list.',
    [-3]: 'Only a Super Admin can reinstate a business.',
    [-4]: 'Only a Suspended business can be reinstated.',
  },
  createZone: {
    0: 'The zone was created.',
    [-1]: 'Enter a zone name and a delivery fee of 0 or more.',
    [-2]: 'A zone with this name already exists. Choose another name.',
    [-3]: 'Only a Super Admin can create zones.',
  },
  zoneFee: {
    0: 'The delivery fee was updated.',
    [-1]: 'Enter a delivery fee of 0 or more.',
    [-3]: 'Only a Super Admin can change delivery fees.',
  },
  assignZone: {
    0: 'The admin was moved to the new zone.',
    [-1]: 'Choose a Zone Admin and an existing zone.',
    [-3]: 'Only a Super Admin can assign zones.',
  },
  issueVoucher: {
    0: 'The voucher was issued.',
    [-1]: 'Check the voucher: the amount must be above 0 (a percentage between 1 and 100) and the expiry date cannot be in the past.',
    [-2]: 'This promo code already exists. Choose another code.',
    [-3]: 'This customer is blacklisted, so they cannot receive vouchers.',
  },
  blacklist: {
    0: 'The customer is blacklisted. Their open orders were cancelled and refunded.',
    [-1]: 'Write a reason for blacklisting this customer.',
    [-3]: 'This customer is outside your zone, so you cannot blacklist them.',
    [-4]: 'This customer is already blacklisted.',
  },
  liftBlacklist: {
    0: 'The blacklist was lifted. The customer can order again.',
    [-3]: 'Only the admin who blacklisted this customer can lift it.',
    [-4]: 'This customer is not blacklisted.',
  },
  registerBusiness: {
    0: 'Your business was submitted. An admin will review it soon.',
    [-1]: 'Some details are missing: name, zone, opening and closing hours, a delivery time above 0, the type and its details (cuisine and food category, or pharmacy type). The phone must have 11 digits.',
    [-2]: 'You already have a business. You can register again only if it was rejected.',
    [-3]: 'Only partners can register a business.',
  },
  updateBusiness: {
    0: 'Your business details were updated.',
    [-1]: 'Check the details: the phone must have 11 digits.',
    [-2]: 'This phone number is already on your business.',
  },
  upsertProduct: {
    0: 'The product was saved.',
    [-1]: 'Fill in the name, category and a price above 0. The price must stay at least twice the current discount.',
    [-3]: 'This product belongs to another business.',
    [-4]: 'Your business is suspended, so you cannot change products until it is reinstated.',
  },
  toggleProduct: {
    0: 'The product availability was updated.',
    [-1]: 'This product no longer exists. Refresh the list.',
    [-4]: 'Your business is suspended, so products cannot be made available yet.',
  },
  promotion: {
    0: 'The discount was saved.',
    [-1]: 'The discount must be between 0 and 50% of the price. Enter a smaller amount.',
  },
  addAddress: {
    0: 'The address was added and is now your active address.',
    [-1]: 'Write the address and choose its zone.',
  },
  updateAddress: {
    0: 'The address was updated.',
    [-1]: 'Write the address and choose its zone.',
    [-3]: 'This address is not yours.',
    [-4]: 'This address has an order on the way, so it cannot be changed now. Try again after delivery.',
  },
  deleteAddress: {
    0: 'The address was deleted.',
    [-3]: 'This address is not yours.',
    [-4]: 'This address is used by a cart or an order, so it cannot be deleted. You can still edit it.',
  },
  activeAddress: {
    0: 'Your active address was changed. The city now shows the businesses that deliver there.',
    [-3]: 'This address is not yours.',
  },
  addCard: {
    0: 'The card was saved.',
    [-1]: 'Check the card: 16 digits, the holder name, and an expiry date that has not passed.',
    [-2]: 'This card is already saved.',
  },
  createCart: {
    0: 'Your cart is ready.',
    [-1]: 'Add a delivery address first, then start a cart.',
    [-2]: 'You already have a cart for this address.',
    [-3]: 'Your account is blacklisted, so you cannot order. Contact support.',
  },
  addToCart: {
    0: 'Added to your cart.',
    [-1]: 'Choose a quantity of at least 1.',
    [-4]: 'This item cannot be added: it is sold out, the business is not active, or your cart belongs to another address. Refresh and try again.',
    [-5]: 'This business does not deliver to your active address. Change your active address or choose another business.',
    [-6]: 'You can order at most 10 of one product. Lower the quantity.',
  },
  removeFromCart: {
    0: 'Removed from your cart.',
    [-1]: 'This item is no longer in your cart.',
    [-4]: 'This cart can no longer be changed. Refresh your cart.',
  },
  checkout: {
    0: 'Your order is placed. Riders are on their way to the businesses.',
    [-1]: 'Choose a payment method. If you picked a voucher, it may have expired: remove it and try again.',
    [-3]: 'Your account is blacklisted, so you cannot check out. Contact support. (Or the voucher belongs to someone else.)',
    [-4]: 'Your cart cannot be checked out right now: an item is sold out, a business is closed, the voucher was already used, or your active address changed. Review your cart and try again.',
    [-5]: 'A business in your cart does not deliver to your active address. Remove it or change your active address.',
    [-7]: 'The payment cannot be made: your wallet balance is not enough or the card is missing or expired. Choose Cash or another card.',
    [-8]: 'No rider is available in your zone right now. Try again in a few minutes.',
    [-9]: 'Your cart is empty. Add products before checking out.',
  },
  cancelOrder: {
    0: 'Your order was cancelled. Card and wallet payments were refunded to your wallet.',
    [-1]: 'This order no longer exists. Refresh your orders.',
    [-4]: 'This order cannot be cancelled because it was already cancelled or a part of it was already picked up.',
  },
  reorder: {
    0: 'A new cart with the same products is ready. Review it and check out.',
    [-1]: 'This order no longer exists. Refresh your orders.',
    [-2]: 'You already have an open cart for this address. Check it out or empty it first.',
    [-3]: 'Choose one of your own addresses. Blacklisted accounts cannot reorder.',
    [-5]: 'This address is in another zone than the original order. Choose an address in the same zone.',
    [-9]: 'None of these products can be ordered right now.',
  },
  feedback: {
    0: 'Thank you for your feedback.',
    [-1]: 'Write a headline and choose a rating from 1 to 5.',
    [-2]: 'You already left feedback for this part of the order.',
    [-4]: 'You can leave feedback once this part of the order is delivered.',
  },
  rateRider: {
    0: 'Thank you for rating your rider.',
    [-1]: 'Choose a rating from 1 to 5.',
    [-2]: 'You already rated this rider for this delivery.',
    [-4]: 'You can rate the rider once this part of the order is delivered.',
  },
  favorite: {
    0: 'Your favorites were updated.',
    [-1]: 'This item no longer exists.',
  },
  riderAvailability: {
    0: 'Your availability was updated.',
    [-1]: 'Choose available or unavailable.',
  },
  pickedUp: {
    0: 'Marked as picked up. Head to the customer.',
    [-1]: 'This delivery no longer exists. Refresh the list.',
    [-4]: 'This delivery is not waiting for pick-up anymore. Refresh the list.',
  },
  delivered: {
    0: 'Marked as delivered. Well done.',
    [-1]: 'This delivery no longer exists. Refresh the list.',
    [-4]: 'Mark the order as picked up first.',
  },
};

export function message(action, rc) {
  return ACTIONS[action]?.[rc] ?? GENERIC[rc] ?? 'Something went wrong. Please try again.';
}

/** Send the outcome of a procedure call in one consistent shape. */
export function sendResult(res, action, rc, extra = {}) {
  const ok = rc === 0;
  const { message: custom, ...rest } = extra;
  res.status(ok ? 200 : 422).json({ ok, code: rc, message: custom ?? message(action, rc), ...rest });
}
