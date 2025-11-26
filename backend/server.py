import asyncio
from aiohttp import web
from pysnmp.hlapi.asyncio import (
    SnmpEngine,
    CommunityData,
    UdpTransportTarget,
    ContextData,
    ObjectType,
    ObjectIdentity,
    get_cmd,
)

MIKROTIK_HOST = "192.168.50.87"
SNMP_COMMUNITY = "public"

# OIDs para interface ether1
IF_IN_OCTETS = "1.3.6.1.2.1.2.2.1.10.2"
IF_OUT_OCTETS = "1.3.6.1.2.1.2.2.1.16.2"


async def get_snmp_value(oid):
    engine = SnmpEngine()
    transport = await UdpTransportTarget.create((MIKROTIK_HOST, 161))

    error_indication, error_status, error_index, var_binds = await get_cmd(
        engine,
        CommunityData(SNMP_COMMUNITY),
        transport,
        ContextData(),
        ObjectType(ObjectIdentity(oid)),
    )

    if error_indication or error_status:
        return None

    for name, val in var_binds:
        try:
            return int(val)
        except:
            return str(val)


async def get_bandwidth():
    rx1 = await get_snmp_value(IF_IN_OCTETS)
    tx1 = await get_snmp_value(IF_OUT_OCTETS)

    await asyncio.sleep(1)

    rx2 = await get_snmp_value(IF_IN_OCTETS)
    tx2 = await get_snmp_value(IF_OUT_OCTETS)

    rx_bps = (rx2 - rx1) * 8
    tx_bps = (tx2 - tx1) * 8

    return {
        "mikrotik_ip": MIKROTIK_HOST,
        "interface": await get_interface_name(2),
        "download_bps": round(rx_bps),
        "upload_bps": round(tx_bps),
    }


async def get_interface_name(index):
    oid = f"1.3.6.1.2.1.2.2.1.2.{index}"
    name = await get_snmp_value(oid)
    return name


async def handle_request(request):
    data = await get_bandwidth()
    return web.json_response(data)


async def on_prepare(request, response):
    response.headers["Access-Control-Allow-Origin"] = "*"


app = web.Application()
app.on_response_prepare.append(on_prepare)

app.router.add_get("/", handle_request)

web.run_app(app, host="0.0.0.0", port=4120)
