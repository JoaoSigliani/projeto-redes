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

MIKROTIK_HOST = "192.168.1.87"
SNMP_COMMUNITY = "private"

async def get_snmp(oid):
    engine = SnmpEngine()

    transport = await UdpTransportTarget.create((MIKROTIK_HOST, 161))

    error_indication, error_status, error_index, var_binds = await get_cmd(
        engine,
        CommunityData(SNMP_COMMUNITY),
        transport,
        ContextData(),
        ObjectType(ObjectIdentity(oid))
    )

    if error_indication:
        return {"error": str(error_indication)}

    if error_status:
        return {"error": f"{error_status.prettyPrint()} at {error_index}"}

    result = {}
    for name, val in var_binds:
        result[str(name)] = str(val)

    return result


async def handle_request(request):
    oid = request.rel_url.query.get("oid")
    if not oid:
        return web.json_response({"error": "Missing OID"}, status=400)

    data = await get_snmp(oid)
    return web.json_response(data)

async def on_prepare(request, response):
    response.headers['Access-Control-Allow-Origin'] = '*'
    response.headers['Access-Control-Allow-Methods'] = 'GET,POST,OPTIONS'
    response.headers['Access-Control-Allow-Headers'] = '*'


app = web.Application()
app.on_response_prepare.append(on_prepare)
app.router.add_get("/", handle_request)

web.run_app(app, host="0.0.0.0", port=4120)
