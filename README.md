# India Passport Photo Converter

A web app that turns a photo into the Indian passport size (35 x 45 mm).

> **What's in this repo:** the web page and the upload API. The AWS Lambda function that resizes the photo is not included, so you need your own to run the whole flow.

## How it works

1. You choose a photo, and the page sends it to `/api/upload`.
2. The API stores it in an S3 upload bucket.
3. A Lambda function resizes it and saves it under the same name in a second bucket.
4. The page checks that bucket every 3 seconds, up to 20 times, and downloads the result.

## Run locally

Needs Node.js 20 or newer and an AWS account.

```bash
git clone https://github.com/subhasis-kalia-dev/PassportImgConverterIndia.git
cd PassportImgConverterIndia
npm install
npm run dev
```

Then open http://localhost:3000.

## Settings

Put these in `.env.local`. Never commit that file.

| Variable | Purpose |
| --- | --- |
| `AWS_ACCESS_KEY_ID` | Access key that can only upload to the bucket below |
| `AWS_SECRET_ACCESS_KEY` | Its secret |
| `AWS_REGION` | The bucket's region |
| `AWS_S3_BUCKET` | The bucket for uploaded photos |
| `UPLOADS_PER_MINUTE` | Optional. Uploads per visitor per minute, default `5` |
| `UPLOADS_PER_DAY` | Optional. Total uploads per day, default `200` |
| `TRUST_PROXY` | Optional. Set to `true` if the app runs behind a proxy, so that visitors are told apart. Not needed on Vercel |

The address of the second bucket is written in `components/upload.jsx`. Change it to your own.

## Upload rules

- JPEG and PNG only, up to 10 MB. Vercel's own limit is lower, about 4.5 MB. The file's content is checked, not just its name.
- Each photo is stored under a random name.
- Only this website's own pages can upload from a browser.
- Upload limits are kept in memory per server process and reset on restart. On serverless hosting, where many processes can run, add a limit at the host or in AWS too.

Run the tests with `npm test`.

## AWS setup

- Make the upload bucket trigger the Lambda function when a file is created.
- Let the function read the upload bucket and write to the second one, and nothing else.
- The page reads finished photos directly, so the second bucket must allow that, including by CORS.

**Privacy:** these are people's photos. With this design, anyone who has a finished photo's address can open it. Delete files from both buckets automatically after a short time, and use expiring (presigned) links before real use.

## Built with

Next.js, React, Amazon S3, AWS Lambda
