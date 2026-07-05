# WellSpring Health Application with Docker and Jenkins

WellSpring is a responsive, privacy-friendly wellness dashboard that runs entirely in the browser. It replaces the original game with a practical health application while preserving the lightweight Nginx and Docker deployment.

This repository is the application and pipeline source for Project 01 of my AWS Cloud and DevOps portfolio. The delivery architecture will build the container with Jenkins, store immutable images in Amazon ECR, and deploy them directly to Amazon EC2 through AWS Systems Manager.

[View the Project 01 portfolio case study](https://github.com/soufianexcadiq/Cloud-Devops-Portfolio/tree/main/projects/01-jenkins-ec2-cicd)

## Features

- Personal health profile with locally stored data
- BMI, daily calorie, and hydration calculators
- Personalized wellness targets and daily focus suggestions
- Daily check-ins for mood, sleep, water, steps, and active minutes
- Seven-day wellness trend chart and check-in history
- Educational, rule-based wellness assistant with safety boundaries
- JSON data export and full local reset
- Responsive and accessible interface

> WellSpring provides general educational estimates, not medical diagnosis or treatment advice.

## Run locally

No installation or build step is required.

```powershell
python -m http.server 8080
```

Open `http://localhost:8080`.

## Run with Docker

```powershell
docker build -t wellspring-dashboard .
docker run --rm -p 8080:80 wellspring-dashboard
```

Open `http://localhost:8080`. The container health endpoint is available at `/health`.

## Data and privacy

Profile and check-in data are stored in the browser's `localStorage`. The application has no backend and does not upload health information. Users can export their data as JSON or erase it from the dashboard.

## CI/CD roadmap

```text
GitHub -> Jenkins -> Docker -> Amazon ECR -> Systems Manager -> Amazon EC2
```

The Jenkins pipeline and AWS deployment configuration will be added during Project 01. AWS credentials and private keys must never be committed to this repository.
