# 1. Run the API on Lambda

Date: 2026-12-23
Status: accepted, not deployed yet

## Situation

The app is idle most of the time, has under 50 users, and should cost about $0-2 a month. It still has to handle a short rush when tickets go on sale.

## Decision

Run the Express API as a Docker image on AWS Lambda, behind API Gateway. AWS Lambda Web Adapter sits in the image and turns Lambda events into normal web requests, so the API code knows nothing about Lambda.

## Why

- Lambda costs nothing while idle. ECS Fargate would need a container running all day, and usually a load balancer.
- It adds copies by itself during a rush.
- The same image runs on the Mac, on Lambda or on Fargate, so moving later does not need a rewrite.

## What it costs us

- The first request after a quiet time is slower. The page itself comes from CloudFront, so people see something while the API wakes up.
- Each copy opens its own database connections, so production uses Neon's pooled address.
- Nothing can run in the background after a response is sent.
- Copies are capped at 250 to limit a runaway bill.
