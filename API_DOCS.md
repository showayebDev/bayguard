<!-- Generator: Widdershins v4.0.1 -->

<h1 id="bayinterlock-factory-traffic-and-bay-interlock-api">BayInterlock — Factory Traffic & Bay Interlock API v1.0.0</h1>

> Scroll down for code samples, example requests and responses. Select a language for code samples from the tabs above or the mobile navigation menu.

Development documentation

<h1 id="bayinterlock-factory-traffic-and-bay-interlock-api-default">Default</h1>

## getHealth

<a id="opIdgetHealth"></a>

> Code samples

```shell
# You can also use wget
curl -X GET /health

```

`GET /health`

<h3 id="gethealth-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|

<aside class="success">
This operation does not require authentication
</aside>

## getIndex

<a id="opIdgetIndex"></a>

> Code samples

```shell
# You can also use wget
curl -X GET /

```

`GET /`

<h3 id="getindex-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|

<aside class="success">
This operation does not require authentication
</aside>

<h1 id="bayinterlock-factory-traffic-and-bay-interlock-api-telemetry">Telemetry</h1>

## postApiTelemetryEvents

<a id="opIdpostApiTelemetryEvents"></a>

> Code samples

```shell
# You can also use wget
curl -X POST /api/telemetry/events \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json'

```

`POST /api/telemetry/events`

*Ingest idempotent vehicle arrival and clearance telemetry*

> Body parameter

```json
{
  "event_id": "event-001",
  "junction_id": "junction-a",
  "vehicle_id": "vehicle-42",
  "vehicle_type": "TRUCK",
  "direction": "NORTH",
  "event_type": "VEHICLE_ARRIVED",
  "sequence_no": 18,
  "timestamp": "2026-12-06T13:59:55.000Z"
}
```

```yaml
event_id: event-001
junction_id: junction-a
vehicle_id: vehicle-42
vehicle_type: TRUCK
direction: NORTH
event_type: VEHICLE_ARRIVED
sequence_no: 18
timestamp: 2026-12-06T13:59:55.000Z

```

<h3 id="postapitelemetryevents-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|body|body|object|true|none|
|» event_id|body|string|true|none|
|» junction_id|body|string|false|none|
|» vehicle_id|body|string|true|none|
|» vehicle_type|body|string|true|none|
|» direction|body|string|true|none|
|» event_type|body|string|true|none|
|» sequence_no|body|integer|true|none|
|» timestamp|body|string(date-time)|true|none|

#### Enumerated Values

|Parameter|Value|
|---|---|
|» vehicle_type|EMERGENCY|
|» vehicle_type|TRUCK|
|» vehicle_type|FORKLIFT|
|» vehicle_type|EMPLOYEE_VEHICLE|
|» direction|NORTH|
|» direction|SOUTH|
|» direction|EAST|
|» direction|WEST|
|» event_type|VEHICLE_ARRIVED|
|» event_type|VEHICLE_CLEARED|

> Example responses

> 200 Response

```json
{
  "ok": true,
  "status": "DUPLICATE",
  "event_id": "event-001",
  "message": "Event already processed"
}
```

<h3 id="postapitelemetryevents-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|[OK](https://tools.ietf.org/html/rfc7231#section-6.3.1)|Response for status 200|Inline|
|400|[Bad Request](https://tools.ietf.org/html/rfc7231#section-6.5.1)|Response for status 400|Inline|
|404|[Not Found](https://tools.ietf.org/html/rfc7231#section-6.5.4)|Response for status 404|Inline|
|409|[Conflict](https://tools.ietf.org/html/rfc7231#section-6.5.8)|Response for status 409|Inline|

<h3 id="postapitelemetryevents-responseschema">Response Schema</h3>

#### Enumerated Values

|Property|Value|
|---|---|
|direction|NORTH|
|direction|SOUTH|
|direction|EAST|
|direction|WEST|

Status Code **400**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» code|string|false|none|none|
|» error|string|true|none|none|

Status Code **404**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» code|string|false|none|none|
|» error|string|true|none|none|

Status Code **409**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» code|string|false|none|none|
|» error|string|true|none|none|

<aside class="success">
This operation does not require authentication
</aside>

<h1 id="bayinterlock-factory-traffic-and-bay-interlock-api-junctions">Junctions</h1>

## getApiJunctions

<a id="opIdgetApiJunctions"></a>

> Code samples

```shell
# You can also use wget
curl -X GET /api/junctions/ \
  -H 'Accept: application/json'

```

`GET /api/junctions/`

*List all configured junctions*

> Example responses

> 200 Response

```json
{
  "ok": true,
  "junctions": [
    {
      "id": "junction-a",
      "name": "Main Factory Junction",
      "mode": "AUTOMATIC",
      "phase": "GREEN",
      "activeDirection": "NORTH",
      "targetDirection": "NORTH",
      "desiredSignals": {
        "NORTH": "GREEN",
        "SOUTH": "RED",
        "EAST": "RED",
        "WEST": "RED"
      },
      "actualSignals": {
        "NORTH": "GREEN",
        "SOUTH": "RED",
        "EAST": "RED",
        "WEST": "RED"
      },
      "controllerStatus": "ONLINE",
      "lastCommandId": "command-001",
      "lastCommandStatus": "ACK",
      "overrideExpiresAt": null,
      "phaseEndsAt": "2026-12-06T14:00:00.000Z",
      "version": 12,
      "createdAt": "2026-12-06T13:00:00.000Z",
      "updatedAt": "2026-12-06T13:59:55.000Z"
    }
  ]
}
```

<h3 id="getapijunctions-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|[OK](https://tools.ietf.org/html/rfc7231#section-6.3.1)|Response for status 200|Inline|

<h3 id="getapijunctions-responseschema">Response Schema</h3>

Status Code **200**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» junctions|[object]|true|none|none|
|»» id|string|true|none|none|
|»» name|string|true|none|none|
|»» mode|string|true|none|none|
|»» phase|string|true|none|none|
|»» activeDirection|string,null¦null|true|none|none|
|»» targetDirection|string,null¦null|true|none|none|
|»» desiredSignals|object|true|none|none|
|»»» NORTH|string|true|none|none|
|»»» SOUTH|string|true|none|none|
|»»» EAST|string|true|none|none|
|»»» WEST|string|true|none|none|
|»» actualSignals|object|true|none|none|
|»»» NORTH|string|true|none|none|
|»»» SOUTH|string|true|none|none|
|»»» EAST|string|true|none|none|
|»»» WEST|string|true|none|none|
|»» controllerStatus|string|true|none|none|
|»» lastCommandId|string,null¦null|true|none|none|
|»» lastCommandStatus|string,null¦null|true|none|none|
|»» overrideExpiresAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» phaseEndsAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» version|number|true|none|none|
|»» createdAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» updatedAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

#### Enumerated Values

|Property|Value|
|---|---|
|mode|AUTOMATIC|
|mode|MANUAL|
|mode|EMERGENCY|
|mode|DEGRADED|
|phase|IDLE|
|phase|GREEN|
|phase|YELLOW|
|phase|ALL_RED|
|activeDirection|NORTH|
|activeDirection|SOUTH|
|activeDirection|EAST|
|activeDirection|WEST|
|targetDirection|NORTH|
|targetDirection|SOUTH|
|targetDirection|EAST|
|targetDirection|WEST|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|controllerStatus|ONLINE|
|controllerStatus|OFFLINE|
|controllerStatus|DEGRADED|

<aside class="success">
This operation does not require authentication
</aside>

## postApiJunctions

<a id="opIdpostApiJunctions"></a>

> Code samples

```shell
# You can also use wget
curl -X POST /api/junctions/ \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json'

```

`POST /api/junctions/`

*Dynamically create and configure a new factory junction*

> Body parameter

```json
{
  "id": "junction-a",
  "name": "Main Factory Junction",
  "initial_controller_status": "ONLINE",
  "operator_id": "operator-1"
}
```

```yaml
id: junction-a
name: Main Factory Junction
initial_controller_status: ONLINE
operator_id: operator-1

```

<h3 id="postapijunctions-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|body|body|object|true|none|
|» id|body|string|true|none|
|» name|body|string|true|none|
|» initial_controller_status|body|string|false|none|
|» operator_id|body|string|false|none|

#### Enumerated Values

|Parameter|Value|
|---|---|
|» initial_controller_status|ONLINE|
|» initial_controller_status|OFFLINE|

> Example responses

> 201 Response

```json
{
  "ok": true,
  "junction": {
    "id": "junction-a",
    "name": "Main Factory Junction",
    "mode": "AUTOMATIC",
    "phase": "GREEN",
    "activeDirection": "NORTH",
    "targetDirection": "NORTH",
    "desiredSignals": {
      "NORTH": "GREEN",
      "SOUTH": "RED",
      "EAST": "RED",
      "WEST": "RED"
    },
    "actualSignals": {
      "NORTH": "GREEN",
      "SOUTH": "RED",
      "EAST": "RED",
      "WEST": "RED"
    },
    "controllerStatus": "ONLINE",
    "lastCommandId": "command-001",
    "lastCommandStatus": "ACK",
    "overrideExpiresAt": null,
    "phaseEndsAt": "2026-12-06T14:00:00.000Z",
    "version": 12,
    "createdAt": "2026-12-06T13:00:00.000Z",
    "updatedAt": "2026-12-06T13:59:55.000Z"
  },
  "queues": [
    {
      "id": 1,
      "junctionId": "junction-a",
      "direction": "NORTH",
      "queueCount": 2,
      "highestPriorityVehicle": "TRUCK",
      "oldestArrivalAt": "2026-12-06T13:58:00.000Z",
      "lastServedAt": null,
      "lastSequenceNo": 18,
      "updatedAt": "2026-12-06T13:59:55.000Z"
    }
  ]
}
```

<h3 id="postapijunctions-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|201|[Created](https://tools.ietf.org/html/rfc7231#section-6.3.2)|Response for status 201|Inline|
|409|[Conflict](https://tools.ietf.org/html/rfc7231#section-6.5.8)|Response for status 409|Inline|

<h3 id="postapijunctions-responseschema">Response Schema</h3>

Status Code **201**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» junction|object|true|none|none|
|»» id|string|true|none|none|
|»» name|string|true|none|none|
|»» mode|string|true|none|none|
|»» phase|string|true|none|none|
|»» activeDirection|string,null¦null|true|none|none|
|»» targetDirection|string,null¦null|true|none|none|
|»» desiredSignals|object|true|none|none|
|»»» NORTH|string|true|none|none|
|»»» SOUTH|string|true|none|none|
|»»» EAST|string|true|none|none|
|»»» WEST|string|true|none|none|
|»» actualSignals|object|true|none|none|
|»»» NORTH|string|true|none|none|
|»»» SOUTH|string|true|none|none|
|»»» EAST|string|true|none|none|
|»»» WEST|string|true|none|none|
|»» controllerStatus|string|true|none|none|
|»» lastCommandId|string,null¦null|true|none|none|
|»» lastCommandStatus|string,null¦null|true|none|none|
|»» overrideExpiresAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» phaseEndsAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» version|number|true|none|none|
|»» createdAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» updatedAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» queues|[object]|true|none|none|
|»» id|number|true|none|none|
|»» junctionId|string|true|none|none|
|»» direction|string|true|none|none|
|»» queueCount|number|true|none|none|
|»» highestPriorityVehicle|string,null¦null|true|none|none|
|»» oldestArrivalAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» lastServedAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» lastSequenceNo|number|true|none|none|
|»» updatedAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

#### Enumerated Values

|Property|Value|
|---|---|
|mode|AUTOMATIC|
|mode|MANUAL|
|mode|EMERGENCY|
|mode|DEGRADED|
|phase|IDLE|
|phase|GREEN|
|phase|YELLOW|
|phase|ALL_RED|
|activeDirection|NORTH|
|activeDirection|SOUTH|
|activeDirection|EAST|
|activeDirection|WEST|
|targetDirection|NORTH|
|targetDirection|SOUTH|
|targetDirection|EAST|
|targetDirection|WEST|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|controllerStatus|ONLINE|
|controllerStatus|OFFLINE|
|controllerStatus|DEGRADED|
|direction|NORTH|
|direction|SOUTH|
|direction|EAST|
|direction|WEST|
|highestPriorityVehicle|EMERGENCY|
|highestPriorityVehicle|TRUCK|
|highestPriorityVehicle|FORKLIFT|
|highestPriorityVehicle|EMPLOYEE_VEHICLE|

Status Code **409**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» code|string|false|none|none|
|» error|string|true|none|none|

<aside class="success">
This operation does not require authentication
</aside>

## getApiJunctionsById

<a id="opIdgetApiJunctionsById"></a>

> Code samples

```shell
# You can also use wget
curl -X GET /api/junctions/{id} \
  -H 'Accept: application/json'

```

`GET /api/junctions/{id}`

*Get current state and directional queues for a junction*

<h3 id="getapijunctionsbyid-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|id|path|string|true|none|

> Example responses

> 200 Response

```json
{
  "ok": true,
  "junction": {
    "id": "junction-a",
    "name": "Main Factory Junction",
    "mode": "AUTOMATIC",
    "phase": "GREEN",
    "activeDirection": "NORTH",
    "targetDirection": "NORTH",
    "desiredSignals": {
      "NORTH": "GREEN",
      "SOUTH": "RED",
      "EAST": "RED",
      "WEST": "RED"
    },
    "actualSignals": {
      "NORTH": "GREEN",
      "SOUTH": "RED",
      "EAST": "RED",
      "WEST": "RED"
    },
    "controllerStatus": "ONLINE",
    "lastCommandId": "command-001",
    "lastCommandStatus": "ACK",
    "overrideExpiresAt": null,
    "phaseEndsAt": "2026-12-06T14:00:00.000Z",
    "version": 12,
    "createdAt": "2026-12-06T13:00:00.000Z",
    "updatedAt": "2026-12-06T13:59:55.000Z"
  },
  "queues": [
    {
      "id": 1,
      "junctionId": "junction-a",
      "direction": "NORTH",
      "queueCount": 2,
      "highestPriorityVehicle": "TRUCK",
      "oldestArrivalAt": "2026-12-06T13:58:00.000Z",
      "lastServedAt": null,
      "lastSequenceNo": 18,
      "updatedAt": "2026-12-06T13:59:55.000Z"
    }
  ],
  "active_vehicles": [
    {
      "id": 1,
      "junctionId": "junction-a",
      "vehicleId": "vehicle-42",
      "vehicleType": "TRUCK",
      "direction": "NORTH",
      "arrivedAt": "2026-12-06T13:58:00.000Z"
    }
  ]
}
```

<h3 id="getapijunctionsbyid-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|[OK](https://tools.ietf.org/html/rfc7231#section-6.3.1)|Response for status 200|Inline|
|404|[Not Found](https://tools.ietf.org/html/rfc7231#section-6.5.4)|Response for status 404|Inline|

<h3 id="getapijunctionsbyid-responseschema">Response Schema</h3>

Status Code **200**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» junction|object|true|none|none|
|»» id|string|true|none|none|
|»» name|string|true|none|none|
|»» mode|string|true|none|none|
|»» phase|string|true|none|none|
|»» activeDirection|string,null¦null|true|none|none|
|»» targetDirection|string,null¦null|true|none|none|
|»» desiredSignals|object|true|none|none|
|»»» NORTH|string|true|none|none|
|»»» SOUTH|string|true|none|none|
|»»» EAST|string|true|none|none|
|»»» WEST|string|true|none|none|
|»» actualSignals|object|true|none|none|
|»»» NORTH|string|true|none|none|
|»»» SOUTH|string|true|none|none|
|»»» EAST|string|true|none|none|
|»»» WEST|string|true|none|none|
|»» controllerStatus|string|true|none|none|
|»» lastCommandId|string,null¦null|true|none|none|
|»» lastCommandStatus|string,null¦null|true|none|none|
|»» overrideExpiresAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» phaseEndsAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» version|number|true|none|none|
|»» createdAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» updatedAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» queues|[object]|true|none|none|
|»» id|number|true|none|none|
|»» junctionId|string|true|none|none|
|»» direction|string|true|none|none|
|»» queueCount|number|true|none|none|
|»» highestPriorityVehicle|string,null¦null|true|none|none|
|»» oldestArrivalAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» lastServedAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» lastSequenceNo|number|true|none|none|
|»» updatedAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» active_vehicles|[object]|true|none|none|
|»» id|number|true|none|none|
|»» junctionId|string|true|none|none|
|»» vehicleId|string|true|none|none|
|»» vehicleType|string|true|none|none|
|»» direction|string|true|none|none|
|»» arrivedAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

#### Enumerated Values

|Property|Value|
|---|---|
|mode|AUTOMATIC|
|mode|MANUAL|
|mode|EMERGENCY|
|mode|DEGRADED|
|phase|IDLE|
|phase|GREEN|
|phase|YELLOW|
|phase|ALL_RED|
|activeDirection|NORTH|
|activeDirection|SOUTH|
|activeDirection|EAST|
|activeDirection|WEST|
|targetDirection|NORTH|
|targetDirection|SOUTH|
|targetDirection|EAST|
|targetDirection|WEST|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|controllerStatus|ONLINE|
|controllerStatus|OFFLINE|
|controllerStatus|DEGRADED|
|direction|NORTH|
|direction|SOUTH|
|direction|EAST|
|direction|WEST|
|highestPriorityVehicle|EMERGENCY|
|highestPriorityVehicle|TRUCK|
|highestPriorityVehicle|FORKLIFT|
|highestPriorityVehicle|EMPLOYEE_VEHICLE|
|vehicleType|EMERGENCY|
|vehicleType|TRUCK|
|vehicleType|FORKLIFT|
|vehicleType|EMPLOYEE_VEHICLE|
|direction|NORTH|
|direction|SOUTH|
|direction|EAST|
|direction|WEST|

Status Code **404**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» code|string|false|none|none|
|» error|string|true|none|none|

<aside class="success">
This operation does not require authentication
</aside>

## postApiJunctionsByIdCommands

<a id="opIdpostApiJunctionsByIdCommands"></a>

> Code samples

```shell
# You can also use wget
curl -X POST /api/junctions/{id}/commands \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json'

```

`POST /api/junctions/{id}/commands`

*Submit operator intent (MANUAL_GREEN_REQUEST or RETURN_TO_AUTOMATIC) with safety arbitration*

> Body parameter

```json
{
  "command": "MANUAL_GREEN_REQUEST",
  "direction": "NORTH",
  "duration_seconds": 30,
  "operator_id": "operator-1",
  "reason": "Clear queued traffic"
}
```

```yaml
command: MANUAL_GREEN_REQUEST
direction: NORTH
duration_seconds: 30
operator_id: operator-1
reason: Clear queued traffic

```

<h3 id="postapijunctionsbyidcommands-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|id|path|string|true|none|
|body|body|object|true|none|
|» command_id|body|string|false|none|
|» command|body|string|true|none|
|» direction|body|string|false|none|
|» duration_seconds|body|integer|false|none|
|» force_preempt_manual|body|boolean|false|none|
|» operator_id|body|string|false|none|
|» reason|body|string|false|none|

#### Enumerated Values

|Parameter|Value|
|---|---|
|» command|MANUAL_GREEN_REQUEST|
|» command|RETURN_TO_AUTOMATIC|
|» direction|NORTH|
|» direction|SOUTH|
|» direction|EAST|
|» direction|WEST|

> Example responses

> 200 Response

```json
{
  "ok": true,
  "status": "NO_OP",
  "message": "Junction is already in AUTOMATIC mode",
  "junction": {
    "id": "junction-a",
    "name": "Main Factory Junction",
    "mode": "AUTOMATIC",
    "phase": "GREEN",
    "activeDirection": "NORTH",
    "targetDirection": "NORTH",
    "desiredSignals": {
      "NORTH": "GREEN",
      "SOUTH": "RED",
      "EAST": "RED",
      "WEST": "RED"
    },
    "actualSignals": {
      "NORTH": "GREEN",
      "SOUTH": "RED",
      "EAST": "RED",
      "WEST": "RED"
    },
    "controllerStatus": "ONLINE",
    "lastCommandId": "command-001",
    "lastCommandStatus": "ACK",
    "overrideExpiresAt": null,
    "phaseEndsAt": "2026-12-06T14:00:00.000Z",
    "version": 12,
    "createdAt": "2026-12-06T13:00:00.000Z",
    "updatedAt": "2026-12-06T13:59:55.000Z"
  }
}
```

<h3 id="postapijunctionsbyidcommands-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|[OK](https://tools.ietf.org/html/rfc7231#section-6.3.1)|Response for status 200|Inline|
|400|[Bad Request](https://tools.ietf.org/html/rfc7231#section-6.5.1)|Response for status 400|Inline|
|404|[Not Found](https://tools.ietf.org/html/rfc7231#section-6.5.4)|Response for status 404|Inline|
|409|[Conflict](https://tools.ietf.org/html/rfc7231#section-6.5.8)|Response for status 409|Inline|

<h3 id="postapijunctionsbyidcommands-responseschema">Response Schema</h3>

#### Enumerated Values

|Property|Value|
|---|---|
|mode|AUTOMATIC|
|mode|MANUAL|
|mode|EMERGENCY|
|mode|DEGRADED|
|phase|IDLE|
|phase|GREEN|
|phase|YELLOW|
|phase|ALL_RED|
|activeDirection|NORTH|
|activeDirection|SOUTH|
|activeDirection|EAST|
|activeDirection|WEST|
|targetDirection|NORTH|
|targetDirection|SOUTH|
|targetDirection|EAST|
|targetDirection|WEST|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|controllerStatus|ONLINE|
|controllerStatus|OFFLINE|
|controllerStatus|DEGRADED|
|status|APPLIED|
|status|EXTENDED|
|status|TRANSITION_STARTED|
|mode|AUTOMATIC|
|mode|MANUAL|
|mode|EMERGENCY|
|mode|DEGRADED|
|phase|IDLE|
|phase|GREEN|
|phase|YELLOW|
|phase|ALL_RED|
|activeDirection|NORTH|
|activeDirection|SOUTH|
|activeDirection|EAST|
|activeDirection|WEST|
|targetDirection|NORTH|
|targetDirection|SOUTH|
|targetDirection|EAST|
|targetDirection|WEST|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|controllerStatus|ONLINE|
|controllerStatus|OFFLINE|
|controllerStatus|DEGRADED|

Status Code **400**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» code|string|false|none|none|
|» error|string|true|none|none|

Status Code **404**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» code|string|false|none|none|
|» error|string|true|none|none|

Status Code **409**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» code|string|false|none|none|
|» error|string|true|none|none|

<aside class="success">
This operation does not require authentication
</aside>

<h1 id="bayinterlock-factory-traffic-and-bay-interlock-api-audit">Audit</h1>

## getApiJunctionsByIdHistory

<a id="opIdgetApiJunctionsByIdHistory"></a>

> Code samples

```shell
# You can also use wget
curl -X GET /api/junctions/{id}/history \
  -H 'Accept: application/json'

```

`GET /api/junctions/{id}/history`

*Retrieve filterable immutable audit logs for a specific junction*

<h3 id="getapijunctionsbyidhistory-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|id|path|string|true|none|
|event_type|query|string|false|none|
|direction|query|any|false|none|
|mode|query|any|false|none|
|limit|query|any|false|none|
|offset|query|any|false|none|

#### Enumerated Values

|Parameter|Value|
|---|---|
|direction|NORTH|
|direction|SOUTH|
|direction|EAST|
|direction|WEST|
|direction|ALL|
|mode|AUTOMATIC|
|mode|MANUAL|
|mode|EMERGENCY|
|mode|DEGRADED|

> Example responses

> 200 Response

```json
{
  "ok": true,
  "junction_id": "junction-a",
  "filters": {
    "event_type": "VEHICLE_ARRIVED",
    "direction": "NORTH",
    "mode": "AUTOMATIC"
  },
  "pagination": {
    "limit": 50,
    "offset": 0,
    "count": 1
  },
  "logs": [
    {
      "id": 1,
      "junctionId": "junction-a",
      "eventType": "VEHICLE_ARRIVED",
      "direction": "NORTH",
      "mode": "AUTOMATIC",
      "actor": "vehicle-42",
      "summary": "TRUCK (vehicle-42) VEHICLE_ARRIVED at NORTH. Queue: 2",
      "metadata": {
        "event_id": "event-001",
        "sequence_no": 18,
        "queue_count": 2
      },
      "createdAt": "2026-12-06T13:59:55.000Z"
    }
  ]
}
```

<h3 id="getapijunctionsbyidhistory-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|[OK](https://tools.ietf.org/html/rfc7231#section-6.3.1)|Response for status 200|Inline|
|404|[Not Found](https://tools.ietf.org/html/rfc7231#section-6.5.4)|Response for status 404|Inline|

<h3 id="getapijunctionsbyidhistory-responseschema">Response Schema</h3>

Status Code **200**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» junction_id|string|true|none|none|
|» filters|object|true|none|none|
|»» event_type|string,null¦null|true|none|none|
|»» direction|string,null¦null|true|none|none|
|»» mode|string,null¦null|true|none|none|
|» pagination|object|true|none|none|
|»» limit|number|true|none|none|
|»» offset|number|true|none|none|
|»» count|number|true|none|none|
|» logs|[object]|true|none|none|
|»» id|number|true|none|none|
|»» junctionId|string|true|none|none|
|»» eventType|string|true|none|none|
|»» direction|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» mode|string|true|none|none|
|»» actor|string|true|none|none|
|»» summary|string|true|none|none|
|»» metadata|object,null¦null|true|none|none|
|»»» ^.*$|any|false|none|none|
|»» createdAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

#### Enumerated Values

|Property|Value|
|---|---|
|direction|NORTH|
|direction|SOUTH|
|direction|EAST|
|direction|WEST|
|direction|ALL|
|mode|AUTOMATIC|
|mode|MANUAL|
|mode|EMERGENCY|
|mode|DEGRADED|
|*anonymous*|NORTH|
|*anonymous*|SOUTH|
|*anonymous*|EAST|
|*anonymous*|WEST|
|mode|AUTOMATIC|
|mode|MANUAL|
|mode|EMERGENCY|
|mode|DEGRADED|

Status Code **404**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» code|string|false|none|none|
|» error|string|true|none|none|

<aside class="success">
This operation does not require authentication
</aside>

<h1 id="bayinterlock-factory-traffic-and-bay-interlock-api-controller">Controller</h1>

## postApiControllerAck

<a id="opIdpostApiControllerAck"></a>

> Code samples

```shell
# You can also use wget
curl -X POST /api/controller/ack \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json'

```

`POST /api/controller/ack`

*Simulate physical PLC controller feedback (ACK, NACK, OFFLINE, DELAYED_ACK)*

> Body parameter

```json
{
  "junction_id": "junction-a",
  "command_id": "command-001",
  "response": "ACK"
}
```

```yaml
junction_id: junction-a
command_id: command-001
response: ACK

```

<h3 id="postapicontrollerack-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|body|body|object|true|none|
|» junction_id|body|string|true|none|
|» command_id|body|string|false|none|
|» response|body|string|true|none|
|» delay_ms|body|integer|false|none|
|» reason|body|string|false|none|

#### Enumerated Values

|Parameter|Value|
|---|---|
|» response|ACK|
|» response|NACK|
|» response|OFFLINE|
|» response|DELAYED_ACK|

> Example responses

> 200 Response

```json
{
  "ok": true,
  "status": "ACK_APPLIED",
  "junction": {
    "id": "junction-a",
    "name": "Main Factory Junction",
    "mode": "AUTOMATIC",
    "phase": "GREEN",
    "activeDirection": "NORTH",
    "targetDirection": "NORTH",
    "desiredSignals": {
      "NORTH": "GREEN",
      "SOUTH": "RED",
      "EAST": "RED",
      "WEST": "RED"
    },
    "actualSignals": {
      "NORTH": "GREEN",
      "SOUTH": "RED",
      "EAST": "RED",
      "WEST": "RED"
    },
    "controllerStatus": "ONLINE",
    "lastCommandId": "command-001",
    "lastCommandStatus": "ACK",
    "overrideExpiresAt": null,
    "phaseEndsAt": "2026-12-06T14:00:00.000Z",
    "version": 12,
    "createdAt": "2026-12-06T13:00:00.000Z",
    "updatedAt": "2026-12-06T13:59:55.000Z"
  }
}
```

<h3 id="postapicontrollerack-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|[OK](https://tools.ietf.org/html/rfc7231#section-6.3.1)|Response for status 200|Inline|
|202|[Accepted](https://tools.ietf.org/html/rfc7231#section-6.3.3)|Response for status 202|Inline|
|404|[Not Found](https://tools.ietf.org/html/rfc7231#section-6.5.4)|Response for status 404|Inline|
|409|[Conflict](https://tools.ietf.org/html/rfc7231#section-6.5.8)|Response for status 409|Inline|

<h3 id="postapicontrollerack-responseschema">Response Schema</h3>

Status Code **200**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» status|string|true|none|none|
|» junction|object|true|none|none|
|»» id|string|true|none|none|
|»» name|string|true|none|none|
|»» mode|string|true|none|none|
|»» phase|string|true|none|none|
|»» activeDirection|string,null¦null|true|none|none|
|»» targetDirection|string,null¦null|true|none|none|
|»» desiredSignals|object|true|none|none|
|»»» NORTH|string|true|none|none|
|»»» SOUTH|string|true|none|none|
|»»» EAST|string|true|none|none|
|»»» WEST|string|true|none|none|
|»» actualSignals|object|true|none|none|
|»»» NORTH|string|true|none|none|
|»»» SOUTH|string|true|none|none|
|»»» EAST|string|true|none|none|
|»»» WEST|string|true|none|none|
|»» controllerStatus|string|true|none|none|
|»» lastCommandId|string,null¦null|true|none|none|
|»» lastCommandStatus|string,null¦null|true|none|none|
|»» overrideExpiresAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» phaseEndsAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» version|number|true|none|none|
|»» createdAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» updatedAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

#### Enumerated Values

|Property|Value|
|---|---|
|status|ACK_APPLIED|
|status|TIMEOUT_DEGRADED|
|status|FAIL_SAFE_TRIGGERED|
|mode|AUTOMATIC|
|mode|MANUAL|
|mode|EMERGENCY|
|mode|DEGRADED|
|phase|IDLE|
|phase|GREEN|
|phase|YELLOW|
|phase|ALL_RED|
|activeDirection|NORTH|
|activeDirection|SOUTH|
|activeDirection|EAST|
|activeDirection|WEST|
|targetDirection|NORTH|
|targetDirection|SOUTH|
|targetDirection|EAST|
|targetDirection|WEST|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|controllerStatus|ONLINE|
|controllerStatus|OFFLINE|
|controllerStatus|DEGRADED|

Status Code **202**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» status|string|true|none|none|
|» delay_ms|number|true|none|none|
|» command_id|string|true|none|none|
|» junction|object|true|none|none|
|»» id|string|true|none|none|
|»» name|string|true|none|none|
|»» mode|string|true|none|none|
|»» phase|string|true|none|none|
|»» activeDirection|string,null¦null|true|none|none|
|»» targetDirection|string,null¦null|true|none|none|
|»» desiredSignals|object|true|none|none|
|»»» NORTH|string|true|none|none|
|»»» SOUTH|string|true|none|none|
|»»» EAST|string|true|none|none|
|»»» WEST|string|true|none|none|
|»» actualSignals|object|true|none|none|
|»»» NORTH|string|true|none|none|
|»»» SOUTH|string|true|none|none|
|»»» EAST|string|true|none|none|
|»»» WEST|string|true|none|none|
|»» controllerStatus|string|true|none|none|
|»» lastCommandId|string,null¦null|true|none|none|
|»» lastCommandStatus|string,null¦null|true|none|none|
|»» overrideExpiresAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» phaseEndsAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»»» *anonymous*|number|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|null|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» version|number|true|none|none|
|»» createdAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

*continued*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»» updatedAt|any|true|none|none|

*anyOf*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|any|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|string|false|none|none|

*or*

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|»»» *anonymous*|number|false|none|none|

#### Enumerated Values

|Property|Value|
|---|---|
|mode|AUTOMATIC|
|mode|MANUAL|
|mode|EMERGENCY|
|mode|DEGRADED|
|phase|IDLE|
|phase|GREEN|
|phase|YELLOW|
|phase|ALL_RED|
|activeDirection|NORTH|
|activeDirection|SOUTH|
|activeDirection|EAST|
|activeDirection|WEST|
|targetDirection|NORTH|
|targetDirection|SOUTH|
|targetDirection|EAST|
|targetDirection|WEST|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|NORTH|RED|
|NORTH|YELLOW|
|NORTH|GREEN|
|SOUTH|RED|
|SOUTH|YELLOW|
|SOUTH|GREEN|
|EAST|RED|
|EAST|YELLOW|
|EAST|GREEN|
|WEST|RED|
|WEST|YELLOW|
|WEST|GREEN|
|controllerStatus|ONLINE|
|controllerStatus|OFFLINE|
|controllerStatus|DEGRADED|

Status Code **404**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» code|string|false|none|none|
|» error|string|true|none|none|

Status Code **409**

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|» ok|boolean|true|none|none|
|» code|string|false|none|none|
|» error|string|true|none|none|

<aside class="success">
This operation does not require authentication
</aside>

<h1 id="bayinterlock-factory-traffic-and-bay-interlock-api-stream">Stream</h1>

## getApiStream

<a id="opIdgetApiStream"></a>

> Code samples

```shell
# You can also use wget
curl -X GET /api/stream/ \
  -H 'Accept: application/json'

```

`GET /api/stream/`

*Real-time Server-Sent Events (SSE) stream for live junction state*

<h3 id="getapistream-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|junction_id|query|string|false|none|

> Example responses

> 200 Response

```json
"event: error\ndata: {\"ok\":false,\"error\":\"Junction 'junction-a' not found\"}\n\n"
```

<h3 id="getapistream-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|[OK](https://tools.ietf.org/html/rfc7231#section-6.3.1)|Response for status 200|Inline|

<h3 id="getapistream-responseschema">Response Schema</h3>

<aside class="success">
This operation does not require authentication
</aside>

# Schemas

