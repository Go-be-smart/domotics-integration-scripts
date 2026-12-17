# NIBE SMO 40 + AMS 20 → go be smart

Guide for sending data from a NIBE **SMO 40** control module with an **AMS 20** air/water outdoor unit (e.g. AMS 20-6) to the go be smart dashboard. The heat pump is read out with an ESP running **nibegw** on the RS-485 bus of the SMO 40.

There are two ways to send the data:

- **[A. With Home Assistant](#a-with-home-assistant)**: the *Nibe Heat Pump* integration reads nibegw, and the package [`nibe_smo40_ams20.yaml`](nibe_smo40_ams20.yaml) sends the data
- **[B. Without Home Assistant](#b-without-home-assistant)**: post the JSON from your own software (Node-RED, a Python script, a Prometheus/Mimir exporter, …)

Both use the same [API](#the-api) and the same [register mapping](#register-mapping).

---

## The API

| | |
|---|---|
| Endpoint | `POST https://api.app.gobesmart.io/data/` |
| Header | `Content-Type: application/json` |
| Body | one JSON object per measurement, with the device API key in `api_key` |
| Interval | every 5 minutes |
| Authentication | the device API key (`hdp_...`) you received from go be smart |

Example body:

```json
{
  "timestamp": "2026-12-17T14:35:00+01:00",
  "outdoor_temp": 3.2,
  "supply_temp": 31.0,
  "return_temp": 27.5,
  "supply_setpoint": 32.0,
  "indoor_temp": 20.1,
  "indoor_setpoint": 20.0,
  "flow_rate_lmin": 15.0,
  "hot_water_flag": false,
  "cooling_flag": false,
  "compressor_freq": 42.5,
  "hot_gas_temp": 70.1,
  "liquid_line_temp": 28.3,
  "suction_gas_temp": -2.4,
  "condensor_out_temp": 31.0,
  "power_in_kw": 1.12,
  "total_energy_in_heating_kwh": 5321.4,
  "total_energy_out_heating_kwh": 15000.2,
  "api_key": "hdp_your_api_key_here"
}
```

Rules:

- `timestamp` is ISO 8601 with a UTC offset
- Numbers are sent as JSON numbers, not as strings. Booleans as `true`/`false`
- Every field except `timestamp` and `api_key` is optional. Leave a field out or send `null` when you don't have it; the backend computes what it can from the rest
- A string such as `"unavailable"` in a number field makes the backend reject the whole request
- A wrong key returns `404 No device found with the provided API key`

All available fields are listed in the [Field Reference](../README.md#field-reference) of the general guide.

---

## Register mapping

Register numbers as used by nibegw and the `nibe` Python library (`smo40.json`). The *Factor* column is for raw values: divide the raw register value by it. The Home Assistant integration and most nibegw tools do this already.

| API field | Register | NIBE name | Factor | Note |
|---|---|---|---|---|
| `outdoor_temp` | 40004 | BT1 Outdoor Temperature | 10 | outdoor sensor of the SMO 40. Alternative: 44362 EB101-BT28 (sensor in the outdoor unit, warmer in the sun) |
| `supply_temp` | 44058 | EB101-EP14-BT12 Condensor Out | 10 | water leaving the heat pump |
| `return_temp` | 44055 | EB101-EP14-BT3 Return Temp. | 10 | water going into the heat pump |
| `supply_setpoint` | 43009 | Calc. Supply S1 | 10 | calculated supply temperature from the heating curve |
| `indoor_temp` | 40033 | BT50 Room Temp S1 | 10 | only with a room sensor; otherwise leave out |
| `indoor_setpoint` | 47398 | Room sensor setpoint S1 | 10 | idem |
| `flow_rate_lmin` | — | — | | the SMO 40 has no flow sensor, see [Flow](#flow) |
| `hot_water_flag` | 43086 | Prio | 1 | `true` when Prio = 20 (Hot Water) |
| `cooling_flag` | 43086 | Prio | 1 | `true` when Prio = 60 (Cooling) |
| `compressor_freq` | 44701 | EB101-EP14 Actual Cpr Frequency Outdoor Unit | 10 | Hz |
| `hot_gas_temp` | 44059 | EB101-EP14-BT14 Hot Gas Temp | 10 | |
| `liquid_line_temp` | 44060 | EB101-EP14-BT15 Liquid Line | 10 | |
| `suction_gas_temp` | 44061 | EB101-EP14-BT17 Suction | 10 | |
| `condensor_out_temp` | 44058 | EB101-EP14-BT12 Condensor Out | 10 | same sensor as `supply_temp` |
| `power_in_kw` | — | — | | from your own kWh meter, see [Power](#power) |
| `total_energy_in_heating_kwh` | — or 40997 | External Energy Meter 1 Accumulated Energy | 100 | from your own kWh meter; 40997 only if the meter is connected to the SMO 40 pulse input |
| `total_energy_out_heating_kwh` | 44308 | Heat Meter - Heat Cpr EP14 | 10 | heat produced for heating, **calculated** by the SMO 40 |
| `total_energy_out_dhw_kwh` | 44306 | Heat Meter - HW Cpr EP14 | 10 | only if the SMO 40 makes hot water |

Prio (43086) values: 10 Off, 20 Hot Water, 30 Heat, 40 Pool, 41 Pool 2, 50 Transfer, 60 Cooling.

EB101 is the first outdoor unit. With more outdoor units on one SMO 40, EB102…EB108 have their own registers; send only EB101 per device.

Not sent because there is no API field: defrost status (44703), degree minutes (40940), high/low pressure (44699/44700), charge pump speed (44396), run hours and starts, alarms (45001).

---

## Flow

The heat output is calculated from `supply_temp`, `return_temp` and `flow_rate_lmin`. These three must belong to **the same circuit**.

In a setup where the heat pump runs in its own loop with charge pump **GP12**, separated from the heating circuit by a buffer tank (heating circuit with its own pump **GP10**):

| Circuit | Temperatures | Flow |
|---|---|---|
| Heat pump loop (recommended) | BT12 (44058) / BT3 (44055) | flow of GP12, only while the compressor runs |
| Heating circuit after the buffer | BT25 Ext. Supply (40071) / BT71 Ext. Return (40152) | flow of GP10 |

Over a longer period both give about the same heat, but per 5 minutes they differ: the buffer stores and releases heat. The COP is calculated on the heat pump loop, so use BT12/BT3 with the GP12 flow.

Without a flow sensor, use a fixed flow from the pump display or the installation report. In the Home Assistant package, set `fixed_flow_lmin` at the top of the payload (1 m³/h = 16.67 l/min). It is sent only while the compressor runs and as 0 when it is off. If you don't know the GP12 flow, leave `flow_rate_lmin` out rather than using the GP10 flow with the heat pump temperatures.

---

## Power

The SMO 40 does not measure the electrical power of the heat pump. Use a kWh meter on the heat pump group (outdoor unit + SMO 40 + pumps):

- `power_in_kw`: current power **in kW**. For a sensor in W in Home Assistant, replace the line with:
  ```jinja
  {% set p = states('sensor.YOUR_HEAT_PUMP_POWER_W') | float(none) %}
  "power_in_kw": {{ (p / 1000 if p is not none else none) | to_json }},
  ```
- `total_energy_in_heating_kwh`: the meter's cumulative kWh counter. Without hot water from the heat pump all energy goes to heating. If the SMO 40 also makes hot water and the meter can't split this, send the total as `total_energy_in_heating_kwh` and say so to go be smart

`total_energy_out_heating_kwh` (44308) is NIBE's own heat meter. It is calculated by the SMO 40, not measured, so a COP based on it is an estimate.

---

## A. With Home Assistant

### 1. Connect nibegw to Home Assistant

1. **Settings** → **Devices & Services** → **Add integration** → **Nibe Heat Pump**
2. Choose **NibeGW**, model **SMO 40**, and enter the IP address of the ESP and the ports (default: listening port 9999, remote read port 9999, remote write port 10000)
3. On the SMO 40, check that the nibegw accessory (*MODBUS 40*) is enabled in the menu, so the SMO 40 talks to the ESP

Already reading nibegw with other software? nibegw sends its UDP packets to one address. Either point it at Home Assistant and use Home Assistant as the source, or use route B.

### 2. Enable the registers

Many registers are disabled by default. Go to **Settings** → **Devices & Services** → **Nibe Heat Pump** → **Entities**, search by register number and enable:

`40004`, `44058`, `44055`, `43009`, `43086`, `44701`, `44059`, `44060`, `44061`, `44308` and, if you have a room sensor, `40033` and `47398`.

The integration names each entity after its register, e.g. `sensor.bt1_outdoor_temperature_40004`. Check in **Developer Tools** → **States** that the names match the package; if yours differ, change them in the package. The setpoint 47398 is a `number.` entity because it is writable.

### 3. Store the API key

Add to `/config/secrets.yaml`:

```yaml
gbs_api_key: hdp_your_api_key_here
```

### 4. Enable packages and add the package

Add to `/config/configuration.yaml` (if a `homeassistant:` block already exists, add only the `packages:` line inside it):

```yaml
homeassistant:
  packages: !include_dir_named packages
```

Save [`nibe_smo40_ams20.yaml`](nibe_smo40_ams20.yaml) as `/config/packages/gobesmart.yaml` and:

1. Replace `sensor.YOUR_HEAT_PUMP_POWER_KW` and `sensor.YOUR_HEAT_PUMP_ENERGY_KWH` with your kWh meter, or remove those lines
2. Set `fixed_flow_lmin` if you know the GP12 flow (see [Flow](#flow))
3. Remove the lines for registers you don't have

### 5. Restart and check

1. **Developer Tools** → **YAML** → **Check configuration**
2. **Restart Home Assistant** fully. The first time, reloading YAML is not enough
3. **Developer Tools** → **Actions** → `rest_command.send_data_to_gbs`, YAML mode:
   ```yaml
   action: rest_command.send_data_to_gbs
   data:
     api_key: hdp_your_api_key_here
   ```
4. Check the dashboard. After that the automation sends the data every 5 minutes

For errors, see the troubleshooting table in the [general guide](../README.md#troubleshooting).

---

## B. Without Home Assistant

Build the JSON from the [register mapping](#register-mapping) with your own software and post it every 5 minutes. Test first with curl:

```bash
curl -i -X POST https://api.app.gobesmart.io/data/ \
  -H 'Content-Type: application/json' \
  -d '{
        "timestamp": "2026-12-17T14:35:00+01:00",
        "outdoor_temp": 3.2,
        "supply_temp": 31.0,
        "return_temp": 27.5,
        "compressor_freq": 42.5,
        "power_in_kw": 1.12,
        "api_key": "hdp_your_api_key_here"
      }'
```

A `2xx` response means the data was accepted.

Tips:

- Send the latest value of each register at the moment of sending, not an average over 5 minutes, except for `power_in_kw`, where an average over the interval is better if you have one
- Send cumulative counters (`total_energy_*`) as the counter reading, not as the difference since the previous post
- Don't send a value that is older than about 10 minutes: send `null` instead, so a stopped reader doesn't show up as a heat pump with frozen temperatures
- Keep the API key out of your repository and dashboards, e.g. in an environment variable

See also the general [Home Assistant guide](../README.md).
