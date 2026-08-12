import type { Payload } from "payload";

const TRIAL_HOUSEHOLD_KEY = "trial-household";

const TRIAL_MEMBERS = [
  {
    accessKeyName: "alex",
    displayName: "Alex",
    provisioningKey: "trial-member-alex",
  },
  {
    accessKeyName: "sam",
    displayName: "Sam",
    provisioningKey: "trial-member-sam",
  },
] as const;

type ProvisionTrialHouseholdOptions = {
  accessKeys: { alex: string; sam: string };
  origin: string;
};

type ProvisionedTrial = {
  accessUrls: [string, string];
  householdId: number | string;
  memberships: [
    { displayName: string; id: number | string },
    { displayName: string; id: number | string },
  ];
};

async function findByProvisioningKey(
  payload: Payload,
  collection: "households" | "household-memberships" | "product-accesses",
  provisioningKey: string,
) {
  const result = await payload.find({
    collection,
    where: { provisioningKey: { equals: provisioningKey } },
    limit: 1,
    depth: 0,
  });

  return result.docs[0];
}

export async function provisionTrialHousehold(
  payload: Payload,
  { accessKeys, origin }: ProvisionTrialHouseholdOptions,
): Promise<ProvisionedTrial> {
  const operators = await payload.count({ collection: "users" });
  if (operators.totalDocs === 0) {
    throw new Error(
      "Create the first Payload operator before provisioning trial Household access.",
    );
  }

  const existingHousehold = await findByProvisioningKey(
    payload,
    "households",
    TRIAL_HOUSEHOLD_KEY,
  );
  const household =
    existingHousehold ??
    (await payload.create({
      collection: "households",
      data: { provisioningKey: TRIAL_HOUSEHOLD_KEY },
    }));

  const memberships = [];
  for (const member of TRIAL_MEMBERS) {
    const existing = await findByProvisioningKey(
      payload,
      "household-memberships",
      member.provisioningKey,
    );

    if (existing) {
      memberships.push(
        await payload.update({
          collection: "household-memberships",
          id: existing.id,
          data: {
            displayName: member.displayName,
            household: household.id,
            endedAt: null,
          },
        }),
      );
    } else {
      memberships.push(
        await payload.create({
          collection: "household-memberships",
          data: {
            ...member,
            household: household.id,
          },
        }),
      );
    }
  }

  for (const [index, membership] of memberships.entries()) {
    const provisioningKey = `${TRIAL_MEMBERS[index].provisioningKey}-access`;
    const accessKey = accessKeys[TRIAL_MEMBERS[index].accessKeyName];
    const existing = await findByProvisioningKey(
      payload,
      "product-accesses",
      provisioningKey,
    );
    const data = {
      provisioningKey,
      accessKey,
      username: provisioningKey,
      password: accessKey,
      membership: membership.id,
    };

    if (existing) {
      await payload.update({
        collection: "product-accesses",
        id: existing.id,
        data,
      });
    } else {
      await payload.create({ collection: "product-accesses", data });
    }
  }

  const normalizedOrigin = origin.replace(/\/$/, "");

  return {
    householdId: household.id,
    memberships: memberships.map(({ displayName, id }) => ({ displayName, id })) as
      ProvisionedTrial["memberships"],
    accessUrls: TRIAL_MEMBERS.map(
      ({ accessKeyName }) => accessKeys[accessKeyName],
    ).map(
      (accessKey) => `${normalizedOrigin}/enter/${encodeURIComponent(accessKey)}`,
    ) as ProvisionedTrial["accessUrls"],
  };
}
