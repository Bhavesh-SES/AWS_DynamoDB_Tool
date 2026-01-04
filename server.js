import express from "express";
import { DynamoDBClient, BatchGetItemCommand } from "@aws-sdk/client-dynamodb";

const app = express();
app.use(express.json());

const ALLOWED_REGIONS = [
  "eu-west-1",
  "eu-central-1",
  "ap-southeast-1",
  "us-east-1",
];

const TABLE_NAME = "EventTable"; // same name in all regions
const MAX_EVENT_IDS = 50;

app.post("/api/event-lookup", async (req, res) => {
  try {
    const { region, eventIds } = req.body;

    // 🔒 Validate region
    if (!ALLOWED_REGIONS.includes(region)) {
      return res.status(400).json({ error: "Invalid region selected" });
    }

    // 🔒 Validate eventIds
    if (!Array.isArray(eventIds) || eventIds.length === 0) {
      return res
        .status(400)
        .json({ error: "eventIds must be a non-empty array" });
    }

    if (eventIds.length > MAX_EVENT_IDS) {
      return res
        .status(400)
        .json({ error: "Maximum 50 eventIds allowed per request" });
    }

    const uniqueIds = [...new Set(eventIds.map((id) => id.trim()))];

    const client = new DynamoDBClient({ region });

    const keys = uniqueIds.map((id) => ({
      eventId: { S: id },
    }));

    const command = new BatchGetItemCommand({
      RequestItems: {
        [TABLE_NAME]: {
          Keys: keys,
        },
      },
    });

    const response = await client.send(command);

    const items = (response.Responses?.[TABLE_NAME] || []).map((i) => ({
      eventId: i.eventId?.S,
      channel: i.channel?.S,
      day: i.day?.S,
      description: i.description?.S,
    }));

    const foundIds = new Set(items.map((i) => i.eventId));
    const notFound = uniqueIds.filter((id) => !foundIds.has(id));

    res.json({
      region,
      count: items.length,
      items,
      notFound,
    });
  } catch (err) {
    console.error("Event lookup error:", err);
    res.status(500).json({ error: "Failed to fetch event data" });
  }
});

app.listen(3000, () => {
  console.log("Event Lookup Tool running on port 3000");
});
