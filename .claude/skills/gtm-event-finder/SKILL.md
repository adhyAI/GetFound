---
name: gtm-event-finder
description: Finds events where the ideal customer will be, scores whether each is worth it, and plans what to do before, during and after. Use when the user asks "which events should we attend", "suggest an event", "should we sponsor or speak", "host a workshop", or when trust matters more than reach.
---

# Event finder

## Is an event the right tool?

Yes when the sale needs trust, the price is high, the product is easier to show than explain, or buyers gather in one place. No when the buyer purchases alone online for a small price, or no one can follow up within two days.

## 1. Search

Use the buyer's city or a trip they'd make, and the next 30 to 120 days. Look at Luma, Meetup, Eventbrite, industry associations, partner calendars, and "who's speaking" pages. Open the organizer's own page for every event you list, and confirm the date, place, price and deadline there. Mark anything unconfirmed.

## 2. Score 0 to 5

- **Buyer in the room:** our buyer, not only people like us. Counts double
- **Access:** can we talk, demo, speak or meet speakers?
- **Cost:** all of it, including travel and time. 5 is cheap
- **Timing:** enough time to book meetings first
- **Story:** will it give us original material?

Below 18 of 30, skip it. For a founder selling to founders, a room of 30 buyers beats a hall of 3,000 visitors.

## 3. Choose a role

| Role | When |
| --- | --- |
| Attend | First time, or testing the crowd |
| Speak | We have a result or original data to share. Apply early |
| Host | We know 15 people who'd come. Best control, lowest cost |
| Sponsor | Only after attending once, and with a list of who to meet |

## 4. Plan

- **Before:** ten people to meet, five meetings booked, one page on our site for this audience
- **During:** note each person's problem in their words, with permission
- **After:** a personal message within two days, one article answering the question heard most (gtm-article-writer), and clips or quotes only with consent

Use a tracked link or code for each event (`getfound link <page> --angle EVT --format event --variant <event-slug> --source event`). Follow gtm-publish-check before adding anyone to an email list. A business card is not consent in every country.

## 5. Judge it

Cost per qualified conversation and per customer, 30 and 90 days later. Repeat, change or drop.

## Deliver

Up to five events in a table: name with link, date, place, cost, who will be there, score, role, deadline. Recommend one, and say what to do this week. Log it: `getfound log add events --set event=... --set date=... --set place=... --set cost=... --set score=... --set role=...`.
