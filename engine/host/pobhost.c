/*
 * pobhost <pob-folder> <script.lua> [arguments...]
 *
 * Runs a Lua script inside the PoB folder with the LuaJIT that PoB's syntax
 * needs. The script receives the arguments as `...` and finds what plain Lua
 * cannot do in the global table `host`:
 *
 *   host.scriptDir        folder of the script
 *   host.startDir         working directory the program was started in
 *   host.listdir(path)    {{name = string, isDir = boolean}...} or nil, message
 *   host.documents()      the user's Documents folder, or nil
 *   host.appdata()        the user's application data folder, or nil
 *
 * A Lua error is printed to stderr with a traceback and gives exit code 1.
 */
#include <dirent.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

#include "lua.h"
#include "lauxlib.h"
#include "lualib.h"

/* ---- Windows: use PoB's own lua51.dll ----------------------------------- */
#ifdef _WIN32

#include <windows.h>
#include <shlobj.h>

#define SEPARATOR '\\'
#define MODULE_SUFFIX ".dll"
#define realpath(path, buffer) _fullpath(buffer, path, 0)

/* Every Lua function this file uses, also through the macros in lua.h. */
#define LUA_FUNCTIONS(X) \
	X(luaL_checklstring) X(luaL_loadfile) X(luaL_newstate) X(luaL_openlibs) \
	X(luaL_traceback) X(lua_close) X(lua_createtable) X(lua_getfield) \
	X(lua_objlen) X(lua_pcall) X(lua_pushboolean) X(lua_pushcclosure) \
	X(lua_pushfstring) X(lua_pushnil) X(lua_pushstring) X(lua_rawseti) \
	X(lua_setfield) X(lua_settop) X(lua_tolstring)

#define DECLARE(name) static __typeof__(name) *p_##name;
LUA_FUNCTIONS(DECLARE)

/* The working directory must already be the PoB folder. */
static int load_lua(void)
{
	wchar_t path[MAX_PATH + 16];
	DWORD length = GetCurrentDirectoryW(MAX_PATH, path);
	if (length == 0 || length >= MAX_PATH) {
		fprintf(stderr, "pobhost: the path of the PoB folder is too long\n");
		return 0;
	}
	wcscat(path, L"\\lua51.dll");
	HMODULE dll = LoadLibraryExW(path, NULL, LOAD_WITH_ALTERED_SEARCH_PATH);
	if (!dll) {
		fprintf(stderr, "pobhost: cannot load lua51.dll from the PoB folder (error %lu)\n", GetLastError());
		return 0;
	}
#define LOAD(name) \
	if (!(p_##name = (__typeof__(p_##name))(void *)GetProcAddress(dll, #name))) { \
		fprintf(stderr, "pobhost: lua51.dll has no %s\n", #name); \
		return 0; \
	}
	LUA_FUNCTIONS(LOAD)
	return 1;
}

#define luaL_checklstring p_luaL_checklstring
#define luaL_loadfile p_luaL_loadfile
#define luaL_newstate p_luaL_newstate
#define luaL_openlibs p_luaL_openlibs
#define luaL_traceback p_luaL_traceback
#define lua_close p_lua_close
#define lua_createtable p_lua_createtable
#define lua_getfield p_lua_getfield
#define lua_objlen p_lua_objlen
#define lua_pcall p_lua_pcall
#define lua_pushboolean p_lua_pushboolean
#define lua_pushcclosure p_lua_pushcclosure
#define lua_pushfstring p_lua_pushfstring
#define lua_pushnil p_lua_pushnil
#define lua_pushstring p_lua_pushstring
#define lua_rawseti p_lua_rawseti
#define lua_setfield p_lua_setfield
#define lua_settop p_lua_settop
#define lua_tolstring p_lua_tolstring

static void preload_modules(lua_State *L)
{
	(void)L; /* PoB ships lua-utf8.dll. */
}

/* Lua opens files through the ANSI code page, which the manifest sets to UTF-8. */
static int push_known_folder(lua_State *L, const KNOWNFOLDERID *id)
{
	wchar_t *wide = NULL;
	char path[MAX_PATH * 3];
	if (SHGetKnownFolderPath(id, 0, NULL, &wide) == S_OK
		&& WideCharToMultiByte(CP_ACP, 0, wide, -1, path, sizeof path, NULL, NULL))
		lua_pushstring(L, path);
	else
		lua_pushnil(L);
	CoTaskMemFree(wide);
	return 1;
}

static int host_documents(lua_State *L)
{
	return push_known_folder(L, &FOLDERID_Documents);
}

static int host_appdata(lua_State *L)
{
	return push_known_folder(L, &FOLDERID_RoamingAppData);
}

/* ---- Linux: LuaJIT and lua-utf8 are linked in ---------------------------- */
#else

#define SEPARATOR '/'
#define MODULE_SUFFIX ".so"

int luaopen_utf8(lua_State *L);

static int load_lua(void)
{
	return 1;
}

static void preload_modules(lua_State *L)
{
	lua_getglobal(L, "package");
	lua_getfield(L, -1, "preload");
	lua_pushcfunction(L, luaopen_utf8);
	lua_setfield(L, -2, "lua-utf8");
	lua_pop(L, 2);
}

static int push_home_folder(lua_State *L, const char *name)
{
	const char *home = getenv("HOME");
	if (home)
		lua_pushfstring(L, "%s/%s", home, name);
	else
		lua_pushnil(L);
	return 1;
}

static int host_documents(lua_State *L)
{
	return push_home_folder(L, "Documents");
}

static int host_appdata(lua_State *L)
{
	return push_home_folder(L, ".config");
}

#endif

/* ---- Common ------------------------------------------------------------- */

static int host_listdir(lua_State *L)
{
	const char *path = luaL_checkstring(L, 1);
	DIR *dir = opendir(path);
	if (!dir) {
		lua_pushnil(L);
		lua_pushfstring(L, "%s: %s", path, strerror(errno));
		return 2;
	}
	lua_newtable(L);
	for (struct dirent *entry; (entry = readdir(dir));) {
		if (!strcmp(entry->d_name, ".") || !strcmp(entry->d_name, ".."))
			continue;
		struct stat info;
		const char *full = lua_pushfstring(L, "%s/%s", path, entry->d_name);
		int is_dir = stat(full, &info) == 0 && S_ISDIR(info.st_mode);
		lua_pop(L, 1);

		lua_newtable(L);
		lua_pushstring(L, entry->d_name);
		lua_setfield(L, -2, "name");
		lua_pushboolean(L, is_dir);
		lua_setfield(L, -2, "isDir");
		lua_rawseti(L, -2, (int)lua_objlen(L, -2) + 1);
	}
	closedir(dir);
	return 1;
}

static int add_traceback(lua_State *L)
{
	const char *message = lua_tostring(L, 1);
	luaL_traceback(L, L, message ? message : "error without a message", 1);
	return 1;
}

static void set_module_paths(lua_State *L)
{
	lua_getglobal(L, "package");
	lua_pushstring(L, "./lua/?.lua;./lua/?/init.lua;./?.lua");
	lua_setfield(L, -2, "path");
	lua_pushstring(L, "./lua/?" MODULE_SUFFIX ";./?" MODULE_SUFFIX);
	lua_setfield(L, -2, "cpath");
	lua_pop(L, 1);
}

static void set_host_table(lua_State *L, const char *script_dir, const char *start_dir)
{
	lua_newtable(L);
	lua_pushstring(L, script_dir);
	lua_setfield(L, -2, "scriptDir");
	lua_pushstring(L, start_dir);
	lua_setfield(L, -2, "startDir");
	lua_pushcfunction(L, host_listdir);
	lua_setfield(L, -2, "listdir");
	lua_pushcfunction(L, host_documents);
	lua_setfield(L, -2, "documents");
	lua_pushcfunction(L, host_appdata);
	lua_setfield(L, -2, "appdata");
	lua_setglobal(L, "host");
}

int main(int argc, char **argv)
{
	if (argc < 3) {
		fprintf(stderr, "usage: pobhost <pob-folder> <script.lua> [arguments...]\n");
		return 1;
	}

	/* Resolve everything against the starting folder before leaving it. */
	char *start_dir = getcwd(NULL, 0);
	char *script = realpath(argv[2], NULL);
	if (!start_dir || !script) {
		fprintf(stderr, "pobhost: %s: %s\n", argv[2], strerror(errno));
		return 1;
	}
	if (chdir(argv[1]) != 0) {
		fprintf(stderr, "pobhost: %s: %s\n", argv[1], strerror(errno));
		return 1;
	}
	char *script_dir = strdup(script);
	*strrchr(script_dir, SEPARATOR) = '\0';

	if (!load_lua())
		return 1;
	lua_State *L = luaL_newstate();
	if (!L) {
		fprintf(stderr, "pobhost: not enough memory\n");
		return 1;
	}
	luaL_openlibs(L);
	preload_modules(L);
	set_module_paths(L);
	set_host_table(L, script_dir, start_dir);

	lua_pushcfunction(L, add_traceback);
	int status = luaL_loadfile(L, script);
	if (status == 0) {
		for (int i = 3; i < argc; i++)
			lua_pushstring(L, argv[i]);
		status = lua_pcall(L, argc - 3, 0, 1);
	}
	if (status != 0)
		fprintf(stderr, "pobhost: %s\n", lua_tostring(L, -1));
	lua_close(L);
	return status == 0 ? 0 : 1;
}
