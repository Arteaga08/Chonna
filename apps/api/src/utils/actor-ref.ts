import type { Types } from "mongoose";
import type { ActorRef } from "@chonna/shared";

/** Shape of a `User` populated with only the fields needed to name an actor. */
interface PopulatedActor {
  _id: Types.ObjectId;
  firstName: string;
  paternalLastName: string;
}

/** Display reference of an actor; null when there was none or the account no longer exists. */
function toActorRef(actor: PopulatedActor | null | undefined): ActorRef | null {
  if (!actor || !("firstName" in actor)) return null;
  return { id: actor._id.toString(), name: `${actor.firstName} ${actor.paternalLastName}` };
}

export { toActorRef };
export type { PopulatedActor };
