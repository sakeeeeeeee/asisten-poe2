-- What the engine can do. `api.methods` holds the methods of the JSON
-- protocol; each takes the `params` object of the request. To answer with a
-- specific error, raise a table: error({ code = "...", message = "..." }).

local api = { methods = {} }

function api.methods.hello()
	return { pobVersion = launch.versionNumber, treeVersion = latestTreeVersion }
end

return api
