# Itho Daalderop WPU 5G → go be smart (Home Assistant)

Step-by-step guide for sending data from an Itho Daalderop WPU 4G/5G ground/water source heat pump (e.g. **WPU 65i-5G**, 6.3 kW at W10/W35) to the go be smart dashboard, using the package [`itho_daalderop_wpu_5g.yaml`](itho_daalderop_wpu_5g.yaml).

The heat pump is read out with the NRG Watch **non-CVE wifi module** ([product page](https://www.nrgwatch.nl/products/itho-non-cve-wifi-module), firmware: [Itho WiFi add-on](https://github.com/arjenhiemstra/ithowifi), [WPU wiki page](https://github.com/arjenhiemstra/ithowifi/wiki/Itho-WPU-Heat-pump-support)). The module publishes all WPU values over MQTT, and this package turns them into a go be smart payload.

> The electropaultje ESPHome module and the itho_amber integration are for the Itho HP-S and Amber air/water heat pumps. They don't work on a WPU. The **WPU 6G** uses a different service interface and is not supported by the wifi module.

## Prerequisites

- NRG Watch non-CVE wifi module (WPU 4G or 5G is listed as supported; no RF module or USB power supply needed)
- A **short** UTP network cable (max. 25 cm, CAT6a or better; not included with the module)
- Home Assistant with the **Mosquitto broker** add-on and the **MQTT** integration
- A go be smart device API key (`hdp_...`)

---

## Step 1: Install the module

1. Switch off the heat pump at the circuit breaker
2. Connect the module with the UTP cable to the **black service socket** (RJ45) of the WPU. The module is powered through this cable
3. Switch the heat pump on again

Do not connect the WPU's service socket to a laptop or a network switch.

---

## Step 2: Connect the module to wifi

1. The module starts its own wifi access point. Connect to it with a phone or laptop and enter your home wifi details
2. Open the module's web page on its new IP address (look it up in your router)
3. Update the firmware if a newer version is offered
4. Check the **Itho status** page: you should see values such as *CV supply temp (°C)* and *Temp from source (°C)*. If the page stays empty, check the cable and the socket

---

## Step 3: Set up MQTT

**In Home Assistant:**

1. **Settings** → **Add-ons** → install and start **Mosquitto broker**
2. **Settings** → **Devices & Services**: add the **MQTT** integration if it isn't discovered automatically
3. Create a Home Assistant user for the module (**Settings** → **People** → **Users**), e.g. `itho`, with a password

**On the module's web page (MQTT settings):**

| Setting | Value |
|---|---|
| MQTT active | on |
| Server | IP address of Home Assistant |
| Port | 1883 |
| Username / password | the user from above |
| Base topic | `itho` (default) |
| Home Assistant discovery | not needed (it doesn't cover the WPU) |
| Normalize keys | either setting works |

**Check** in Home Assistant: **Settings** → **Devices & Services** → **MQTT** → **Configure** → **Listen to a topic**: enter `itho/ithostatus` and click **Start listening**. Within a minute you should see a JSON message with the WPU values.

If you use a different base topic, the status topic is `<base topic>/ithostatus`. Change both topic lines at the top of the package to match.

---

## Step 4: Store the API key

Add to `/config/secrets.yaml`:

```yaml
gbs_api_key: hdp_your_api_key_here
```

---

## Step 5: Enable packages

Add to `/config/configuration.yaml` (if a `homeassistant:` block already exists, add only the `packages:` line inside it):

```yaml
homeassistant:
  packages: !include_dir_named packages
```

---

## Step 6: Add the package

1. Save [`itho_daalderop_wpu_5g.yaml`](itho_daalderop_wpu_5g.yaml) as `/config/packages/gobesmart.yaml`
2. Optionally adjust the power estimate settings at the top of the payload (`voltage`, `compressor_pf`, see [Power](#power))

No entity IDs need to be changed: the package creates its own sensor, `sensor.itho_wpu_status`.

---

## Step 7: Restart and check

1. **Developer Tools** → **YAML** → **Check configuration**
2. **Restart Home Assistant** fully. The first time, reloading YAML is not enough
3. **Developer Tools** → **States**: `sensor.itho_wpu_status` should show the status number (e.g. `2`) and have all WPU values as attributes
4. Run the check template below
5. Open the automation **go be smart — post heat pump data** and click **Run actions**. The data should appear in the dashboard within a few minutes. After that it is sent every 5 minutes

---

## Check template

Paste this in **Developer Tools** → **Template**. It calculates every field the same way the package does and checks whether the values are plausible.

```jinja
{%- set e = 'sensor.itho_wpu_status' %}
{%- set a = states[e].attributes if states[e] is not none and states(e) not in ['unavailable', 'unknown'] else {} %}
{%- set voltage = 230 %}
{%- set compressor_pf = 0.9 %}
{%- set status = a.get('Status', a.get('status')) | int(none) %}
{%- set free_cooling = a.get('Free cooling mode active', a.get('free-cooling-mode-active')) | int(none) %}
{%- set flow_lh = a.get('Flow sensor (lt_hr)', a.get('flow-sensor_lthr')) | float(none) %}
{%- set i_comp = a.get('Compressor current (A)', a.get('current-compressor_a')) | float(none) %}
{%- set i_elem = a.get('Current e-element (A)', a.get('current-e-element_a')) | float(0) %}
{%- set room = a.get('Room temp (°C)', a.get('room-temp_c')) | float(none) %}
{%- set room_sp = a.get('Requested room temp (°C)', a.get('requested-roomemp_c')) | float(none) %}
{%- set e_heat = a.get('E-consumption during heating (kWh)', a.get('e-consumption-during-heating_kwh')) | float(none) %}
{%- set e_dhw = a.get('E-consumption during DHW (kWh)', a.get('e-consumption-during-dhw_kwh')) | float(none) %}
{%- set d = {
  'outdoor_temp':     a.get('Outside temp (°C)', a.get('outside-temp_c')) | float(none),
  'supply_temp':      a.get('CV supply temp (°C)', a.get('cv-supply-temp_c')) | float(none),
  'return_temp':      a.get('CV return temp (°C)', a.get('cv-return-temp_c')) | float(none),
  'hot_water_temp':   a.get('Boiler temp up (°C)', a.get('boilertemp-up_c')) | float(none),
  'flow_rate_lmin':   (flow_lh / 60) | round(1) if flow_lh is not none else none,
  'indoor_temp':      room if room else none,
  'indoor_setpoint':  room_sp if room_sp else none,
  'brine_in_temp':    a.get('Temp from source (°C)', a.get('temp-from-source_c')) | float(none),
  'brine_out_temp':   a.get('Temp to source (°C)', a.get('temp-to-source_c')) | float(none),
  'hot_gas_temp':     a.get('Compressed gas temp (°C)', a.get('compressed-gas-temp_c')) | float(none),
  'suction_gas_temp': a.get('Suction gas temp (°C)', a.get('suction-gas-temp_c')) | float(none),
  'liquid_line_temp': a.get('Liquid temp (°C)', a.get('liquid-temp_c')) | float(none),
  'power_in_kw':      (voltage * (i_comp * compressor_pf + i_elem) / 1000) | round(3) if i_comp is not none else none,
  'total_energy_in_heating_kwh': e_heat if e_heat else none,
  'total_energy_in_dhw_kwh':     e_dhw if e_dhw else none,
} %}
{%- set ranges = {
  'outdoor_temp': [-30, 45, '°C'], 'supply_temp': [5, 75, '°C'], 'return_temp': [5, 75, '°C'],
  'hot_water_temp': [5, 80, '°C'], 'flow_rate_lmin': [0, 40, 'l/min'], 'indoor_temp': [5, 35, '°C'],
  'indoor_setpoint': [5, 30, '°C'], 'brine_in_temp': [-10, 25, '°C'], 'brine_out_temp': [-15, 25, '°C'],
  'hot_gas_temp': [-10, 130, '°C'], 'suction_gas_temp': [-30, 30, '°C'], 'liquid_line_temp': [-10, 70, '°C'],
  'power_in_kw': [0, 9, 'kW'], 'total_energy_in_heating_kwh': [0, 1000000, 'kWh'], 'total_energy_in_dhw_kwh': [0, 1000000, 'kWh'],
} %}
{%- set status_names = {0: 'init', 1: 'off', 2: 'heating', 3: 'hot water', 4: 'cooling', 5: 'venting'} %}
SENSOR: {{ e }} = {{ states(e) }}{{ '  ❌ no data from the module, see Troubleshooting' if not a }}
Status: {{ status }} ({{ status_names.get(status, 'unknown') }})

FIELDS
{%- for k, v in d.items() %}
{%- set r = ranges[k] %}
{{ '❌ empty (null)' if v is none else ('✅' if r[0] <= v <= r[1] else '⚠️ outside ' ~ r[0] ~ '…' ~ r[1]) }}  {{ k }} = {{ v }} {{ r[2] if v is not none }}
{%- endfor %}
{{ '✅' if status is not none else '❌ empty (null)' }}  hot_water_flag = {{ (status == 3) if status is not none else none }}
{{ '✅' if status is not none else '❌ empty (null)' }}  cooling_flag = {{ (status == 4 or free_cooling == 1) if status is not none else none }}

CHECKS
{%- set running = (i_comp or 0) > 1 %}
Compressor: {{ 'running (' ~ i_comp ~ ' A)' if running else 'off, the checks below only make sense while it runs' }}
{%- if running %}
{{ '✅' if d.flow_rate_lmin and d.flow_rate_lmin > 0 else '⚠️' }}  flow > 0 ({{ d.flow_rate_lmin }} l/min)
{{ '✅' if d.supply_temp is not none and d.return_temp is not none and d.supply_temp > d.return_temp else '⚠️' }}  supply warmer than return ({{ d.supply_temp }} > {{ d.return_temp }})
{{ '✅' if d.brine_in_temp is not none and d.brine_out_temp is not none and d.brine_in_temp > d.brine_out_temp else '⚠️' }}  source cooled down (from source {{ d.brine_in_temp }} > to source {{ d.brine_out_temp }})
{{ '✅' if d.hot_gas_temp is not none and d.suction_gas_temp is not none and d.hot_gas_temp > d.suction_gas_temp + 10 else '⚠️' }}  hot gas well above suction gas ({{ d.hot_gas_temp }} > {{ d.suction_gas_temp }})
{%- if d.flow_rate_lmin and d.supply_temp is not none and d.return_temp is not none %}
{%- set heat = (d.flow_rate_lmin / 60 * 4.19 * (d.supply_temp - d.return_temp)) | round(2) %}
ℹ️  heat output {{ heat }} kW{{ ', COP ≈ ' ~ (heat / d.power_in_kw) | round(1) if d.power_in_kw }}{{ '  ⚠️ COP implausible, check power estimate' if d.power_in_kw and not (2.5 <= heat / d.power_in_kw <= 7) }}
{%- endif %}
{%- endif %}
```

- **SENSOR**: if this shows ❌, Home Assistant receives nothing from the module. See [Troubleshooting](#troubleshooting)
- **FIELDS**: ✅ means within a normal range, ⚠️ means an odd value, ❌ means the field is sent as `null`. Some fields are expected to be empty, see [Mapping](#mapping)
- **CHECKS**: only shown while the compressor runs. Run the template again when the heat pump is active

If you changed `voltage` or `compressor_pf` in the package, make the same change at the top of this template.

---

## Mapping

| WPU value (label / normalized key) | API field | Note |
|---|---|---|
| Outside temp (°C) / `outside-temp_c` | `outdoor_temp` | only valid if an outdoor sensor is connected to the WPU. Otherwise replace it with a weather entity, e.g. `state_attr('weather.home', 'temperature')` |
| CV supply temp (°C) / `cv-supply-temp_c` | `supply_temp` | |
| CV return temp (°C) / `cv-return-temp_c` | `return_temp` | |
| Boiler temp up (°C) / `boilertemp-up_c` | `hot_water_temp` | top of the integrated tank |
| Flow sensor (lt_hr) / `flow-sensor_lthr` | `flow_rate_lmin` | ÷ 60. Measured by the WPU, so heat output and COP are reliable |
| Room temp (°C) / `room-temp_c` | `indoor_temp` | only with an OpenTherm thermostat; 0 is sent as `null` |
| Requested room temp (°C) / `requested-roomemp_c` | `indoor_setpoint` | idem |
| Status / `status` | `hot_water_flag`, `cooling_flag` | 0 init, 1 off, 2 heating, 3 hot water, 4 cooling, 5 venting |
| Free cooling mode active / `free-cooling-mode-active` | `cooling_flag` | |
| Temp from source (°C) / `temp-from-source_c` | `brine_in_temp` | water from the well/ground loop into the heat pump |
| Temp to source (°C) / `temp-to-source_c` | `brine_out_temp` | water back to the source |
| Compressed gas temp (°C) / `compressed-gas-temp_c` | `hot_gas_temp` | |
| Suction gas temp (°C) / `suction-gas-temp_c` | `suction_gas_temp` | |
| Liquid temp (°C) / `liquid-temp_c` | `liquid_line_temp` | |
| Compressor current (A) + Current e-element (A) | `power_in_kw` | estimate, see below |
| E-consumption during heating (kWh) | `total_energy_in_heating_kwh` | 0 is sent as `null` |
| E-consumption during DHW (kWh) | `total_energy_in_dhw_kwh` | 0 is sent as `null` |

Not sent: compressor frequency (the WPU 5G has an on/off compressor), source flow (only a setpoint is available), CV pressure, valve and pump percentages, run hours and starts, error codes, and cooling/standby energy (no API field).

---

## Power

The WPU has no power meter. The package estimates the electrical power from the currents the WPU measures:

```
power_in_kw = voltage × (compressor current × compressor_pf + element current) / 1000
```

The defaults are 230 V and a compressor power factor of 0.9. The electric element is resistive, so no power factor applies. Circulation pump and well pump (together roughly 50–150 W) are not included.

If you have a kWh meter or smart plug on the heat pump group in Home Assistant, replace the `power_in_kw` line with that sensor (in kW).

The energy counters (*E-consumption …*) come from the WPU itself. On newer units (hardware version 78, 2023 and later) they may stay at 0; they are then sent as `null`.

---

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| `sensor.itho_wpu_status` does not exist | Package not loaded, or the MQTT integration is missing. Restart fully and run **Check configuration** |
| `sensor.itho_wpu_status` is `unknown` or `unavailable` | No messages on `itho/ithostatus`. Check the module's MQTT settings and **Listen to a topic** (Step 3). The sensor becomes unavailable when nothing has arrived for 10 minutes |
| Module's status page is empty | The module doesn't talk to the WPU. Check that the cable is in the black service socket and is short (max. 25 cm) |
| All fields empty, but the sensor has attributes | Unexpected key names. Compare the attribute names in **Developer Tools** → **States** with the [Mapping](#mapping) |
| `outdoor_temp` is empty, ⚠️ or never changes | No outdoor sensor connected to the WPU. Use a weather entity instead |
| `indoor_temp` is always empty | No OpenTherm thermostat connected to the WPU. Use a room sensor from Home Assistant if you have one |
| `Action rest_command.send_data_to_gbs does not exist` | Package not loaded. Restart fully, check the location `/config/packages/gobesmart.yaml`, run **Check configuration** |
| `Integration 'rest_command' has duplicate key` | An old `rest_command:` block with the same name is still in `configuration.yaml` |
| `unknown scalar tag !secret` | The automation was pasted into the UI editor. Keep it in the package file |
| `No device found with the provided API key` (404) | Wrong key in `secrets.yaml`. Keys start with `hdp_` |
| Log warning about state attributes exceeding the maximum size | Harmless: the recorder then skips storing the attributes. To silence it, exclude the sensor from the recorder (below) |

To keep the large status sensor out of the history database, add to `configuration.yaml`:

```yaml
recorder:
  exclude:
    entities:
      - sensor.itho_wpu_status
```

See also the general [Home Assistant guide](../README.md).
