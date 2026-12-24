/** The five entities of the notifications service, by the key its functions reach them under. */
import { Delivery } from "./delivery.entity.js";
import { Device } from "./device.entity.js";
import { Item } from "./item.entity.js";
import { Membership } from "./membership.entity.js";
import { Preference } from "./preference.entity.js";

export const notificationEntities = {
  items: Item,
  deliveries: Delivery,
  devices: Device,
  preferences: Preference,
  memberships: Membership,
};
