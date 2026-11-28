[🌐 **Live Demo — Bank Network Monitor**](https://bank-network-monitor.onrender.com/)

# Bank Network Monitoring & Troubleshooting System

A local web dashboard for monitoring **authorized** network endpoints and practicing networking fundamentals. Built with HTML, CSS, JavaScript, Node.js/Express, SQLite, and an optional C++ TCP client/server demo.

## Features
- Dashboard with device totals, online/offline status, average latency, and summary chart
- Device inventory CRUD (create/edit/delete) with IPv4 validation
- TCP connectivity checks to the user-configured IP and port (no subnet scanning)
- Monitoring history and CSV export
- Alert creation on transition to offline; acknowledge and clear acknowledged alerts
- Topology-style grouping by location (illustrative, not automatic discovery)
- IPv4/CIDR subnet calculator
- Text network-log analyzer
- Local host/interface info panel
- Dark/light appearance toggle with saved preference
- Responsive layout for desktop/tablet/mobile

## Requirements
- Node.js 18+ (20+ recommended)
- npm
- Optional C++ compiler for the TCP demo

## Run
1. Extract this ZIP.
2. Open the folder in a terminal.
3. Run `npm install`
4. Run `npm start`
5. Open `http://localhost:3000`

The database file `network-monitor.db` is created automatically on first run. Three sample devices are seeded. The demo router uses a private address and may show offline in your environment; remove or edit sample devices to use systems you own or have permission to test.

## Network testing safety
Only add IP addresses/ports you own or are explicitly authorized to monitor. The app performs TCP connection checks only for configured endpoints. It does not perform scanning, exploitation, packet interception, or credential collection. Host information may expose local interface addresses; keep the app local.

## C++ TCP Demo
The `cpp/` directory contains a standalone TCP server and client:
- Linux/macOS: compile with `g++ server.cpp -o tcp-server` and `g++ client.cpp -o tcp-client`; run the server first in one terminal, then client in another.
- Windows: use MinGW with Winsock support or Visual Studio. Windows build notes are included in source comments.

The demo uses port `5050` on localhost by default. Change the port in both files if required.

## API
- `GET /api/health`
- `GET /api/devices`
- `POST /api/devices`
- `PUT /api/devices/:id`
- `DELETE /api/devices/:id`
- `POST /api/check/:id`
- `POST /api/check-all`
- `GET /api/stats`
- `GET /api/checks`
- `GET /api/alerts`
- `POST /api/alerts/:id/ack`
- `DELETE /api/alerts` (clears acknowledged alerts)
- `GET /api/host`

## Limitations
- Monitoring is TCP port reachability, not ICMP ping or packet-loss measurement.
- Device status can be affected by firewalls, service availability, routing, or the selected port.
- Topology view is a visual grouping by configured location; it is not network discovery.
- Sample entries are examples. Do not use the public sample IP as a target unless permitted by your policy/environment.
- This is a resume/learning project, not an official banking network-management product.
