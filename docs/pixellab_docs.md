# PixelLab MCP Tools - AI Assistant Guide

> Generate pixel art assets directly from your AI coding assistant using the Model Context Protocol (MCP)

You have access to PixelLab's MCP tools for creating game-ready pixel art. This guide explains what tools are available and how to use them effectively.

## ⚠️ IMPORTANT: These are MCP tools, not REST endpoints

- If you see PixelLab tools available (like `create_character`, `animate_character`), use them directly
- If you don't see these tools, tell the user MCP isn't configured - don't try curl or v2 API
- Tool names may be prefixed (`mcp__pixellab__create_character`) or bare (`create_character`) depending on client
- Download URLs like `/mcp/characters/{id}/download` are the only direct HTTP endpoints

## What is PixelLab MCP?

PixelLab MCP (also called "Vibe Coding") lets you generate pixel art characters, animations, and tilesets while coding. The tools are non-blocking - they return job IDs immediately and process in the background (typically 2-5 minutes).

## Other PixelLab Interfaces

If users mention these, they're using different PixelLab interfaces:
- **Web interfaces**: Character Creator, Map Workshop, Simple Creator (visual tools at pixellab.ai)
- **Editor plugins**: Aseprite extension, Pixelorama integration
- **API v1**: Legacy REST endpoints (deprecated)
- **API v2**: Modern REST API for programmatic usage
  - Documentation: https://api.pixellab.ai/v2/llms.txt
  - You can use these endpoints directly via HTTP requests when writing code
  - Same functionality as MCP but through REST calls
  - Useful for: batch processing, custom integrations, live in-game asset generation
  - Also useful when you need endpoints not available as MCP tools (use at own risk - MCP tools are made for easy AI usage)

Note: Characters and tilesets created via MCP will appear in Character Creator and Map Workshop web interfaces respectively (if using the same account).

## MCP/Vibe Coding Setup

1. Get your API token at https://pixellab.ai/vibe-coding
2. Configure your AI assistant (Cursor, Claude Code, VS Code, etc.)
3. Start generating game assets while coding

### MCP Configuration
```json
{
  "mcpServers": {
    "pixellab": {
      "url": "https://api.pixellab.ai/mcp",
      "transport": "http",
      "headers": {
        "Authorization": "Bearer YOUR_API_TOKEN"
      }
    }
  }
}
```

## Key Concepts

### Non-Blocking Operations
All creation tools return immediately with job IDs:
- Submit request → Get job ID instantly
- Process runs in background (2-5 minutes)
- Check status with corresponding `get_*` tool
- Download when ready (UUID serves as access key)
- **No authentication for downloads**: Share download links freely - UUID acts as the key

### Workflow Pattern
```python
# 1. Create (returns immediately)
result = create_character(description='wizard', n_directions=8)
character_id = result.character_id

# 2. Queue animations immediately (no waiting!)
animate_character(character_id, 'walk')
animate_character(character_id, 'idle')

# 3. Check status later
status = get_character(character_id)
```

### Connected Tilesets
Create seamless terrain transitions by chaining tilesets:
```python
# First tileset returns base_tile_ids immediately
t1 = create_topdown_tileset('ocean', 'beach')

# Chain next tileset using base tile ID (no waiting!)
t2 = create_topdown_tileset('beach', 'grass', lower_base_tile_id=t1.beach_base_id)
```

## Available Tools

### Character & Animation Tools

**💡 Tips:**
- Characters are stored permanently and can be reused
- Animations can be queued immediately after character creation
- 4 directions: south, west, east, north
- 8 directions: adds south-east, north-east, north-west, south-west
- Canvas size is total area; character will be ~60% of canvas height

#### `create_character`
Queue a character creation job with 4 or 8 directional views.
    
    4 directions: south, west, east, north
    8 directions: south, south-west, west, north-west, north, north-east, east, south-east
    
    Returns immediately with job and character IDs.
    Processing takes 2-3 minutes for 4 directions, 3-5 minutes for 8 directions.
    Use get_character to check on your character and animations.

**Example:**
```python
create_character(
    description='brave knight with shining armor',
    n_directions=8,  # 4 or 8
    size=48,  # 16-128 pixels
    proportions='{"type": "preset", "name": "heroic"}'
)
```

**Parameters:**
- `description`: str (optional) [default: annotation=NoneType required=True description="Character appearance (e.g., 'cute wizard with blue robes')"]
- `name`: Optional (optional) [default: annotation=NoneType required=False default=None description="Character name for reference (e.g., 'Blue Wizard')"]
- `n_directions`: Literal (optional) [default: annotation=NoneType required=False default=8 description='Number of directional views (4 or 8)'] - Use 8 for full rotation, 4 for cardinal directions
- `proportions`: Optional (optional) [default: annotation=NoneType required=False default='{"type": "preset", "name": "default"}' description='Character body proportions as JSON string. PRESET: Use built-in proportions like \'{"type": "preset", "name": "chibi"}\' (options: default, chibi, cartoon, stylized, realistic_male, realistic_female, heroic). CUSTOM: Define exact values like \'{"type": "custom", "head_size": 1.5, "arms_length": 0.8, "legs_length": 0.9, "shoulder_width": 0.7, "hip_width": 0.8}\' (all values 0.5-2.0)'] - Presets: default, chibi, cartoon, stylized, realistic_male, realistic_female, heroic
- `size`: int (optional) [default: annotation=NoneType required=False default=48 description='Canvas size in pixels. Character will be ~60% of canvas height (e.g., 48px canvas = ~29px tall character)' metadata=[Ge(ge=16), Le(le=128)]] - Canvas size in pixels (character ~60% of height)
- `outline`: Optional (optional) [default: annotation=NoneType required=False default='single color black outline' description='Outline style']
- `shading`: Optional (optional) [default: annotation=NoneType required=False default='basic shading' description='Shading complexity']
- `detail`: Optional (optional) [default: annotation=NoneType required=False default='medium detail' description='Detail level']
- `ai_freedom`: float (optional) [default: annotation=NoneType required=False default=750 description='Creative freedom (100=strict, 999=creative)' metadata=[Ge(ge=100), Le(le=999)]]
- `view`: Literal (optional) [default: annotation=NoneType required=False default='low top-down' description='Camera angle']

#### `animate_character`
Queue animation jobs for an existing character.
    
    Automatically generates the animation for all stored directions (4 or 8).
    The animation inherits the character's style settings.
    Frame count is determined by the template animation.
    Returns immediately with job IDs.
    
    Processing takes 2-4 minutes depending on number of directions.
    Use get_character to check on your character and animations.

**Example:**
```python
animate_character(
    character_id='uuid-from-create',
    template_animation_id='walking',  # Check tool description for full list
    action_description='walking proudly'  # optional customization
)
```

**Parameters:**
- `character_id`: str (optional) [default: annotation=NoneType required=True description='Character ID from create_character_X_directions']
- `template_animation_id`: str (optional) [default: annotation=NoneType required=True description='Template animation ID (required). Available: `backflip`, `breathing-idle`, `cross-punch`, `crouched-walking`, `crouching`, `drinking`, `falling-back-death`, `fight-stance-idle-8-frames`, `fireball`, `flying-kick`, `front-flip`, `getting-up`, `high-kick`, `hurricane-kick`, `jumping-1`, `jumping-2`, `lead-jab`, `leg-sweep`, `picking-up`, `pull-heavy-object`, `pushing`, `roundhouse-kick`, `running-4-frames`, `running-6-frames`, `running-8-frames`, `running-jump`, `running-slide`, `sad-walk`, `scary-walk`, `surprise-uppercut`, `taking-punch`, `throw-object`, `two-footed-jump`, `walk`, `walk-1`, `walk-2`, `walking`, `walking-10`, `walking-2`, `walking-3`, `walking-4`, `walking-4-frames`, `walking-5`, `walking-6`, `walking-6-frames`, `walking-7`, `walking-8`, `walking-8-frames`, `walking-9`']
- `action_description`: Optional (optional) [default: annotation=NoneType required=False default=None description="Custom action description focusing on the movement or pose only (e.g., 'walking stealthily', 'walking quickly', 'running', 'jumping', 'casting spell'). Avoid environmental details like locations or objects. If not provided, uses default for template_animation_id."]
- `animation_name`: Optional (optional) [default: annotation=NoneType required=False default=None description='Custom name for this animation (defaults to action name)']

#### `get_character`
Get complete character information including rotations, animations, and download link.
    
    Returns:
    - Character details and metadata
    - All rotation image URLs
    - List of animations with their status
    - Pending jobs for this character
    - ZIP download URL
    - Optional preview image

**Parameters:**
- `character_id`: str (optional) [default: annotation=NoneType required=True description='Character ID to retrieve']
- `include_preview`: bool (optional) [default: annotation=NoneType required=False default=True description='Include preview image of all directions']

#### `list_characters`
List all your created characters.
    
    Returns a paginated list of characters with basic information.
    Use get_character for detailed information about a specific character.

**Parameters:**
- `limit`: int (optional) [default: annotation=NoneType required=False default=10 description='Maximum number of characters to return' metadata=[Ge(ge=1), Le(le=50)]]
- `offset`: int (optional) [default: annotation=NoneType required=False default=0 description='Number of characters to skip' metadata=[Ge(ge=0)]]

#### `delete_character`
Delete a character and all its associated data.

**Parameters:**
- `character_id`: str (optional) [default: annotation=NoneType required=True description='Character ID to delete']

### Top-Down Tileset Tools

**💡 Wang Tileset System:**
- Creates 16 tiles covering all corner combinations
- Perfect for seamless terrain transitions
- Use base_tile_ids to chain multiple tilesets
- tile_size: typically 16x16 or 32x32 pixels
- transition_size: 0=sharp, 0.25=medium, 0.5=wide blend

#### `create_topdown_tileset`
Generate a Wang tileset for top-down game maps with corner-based autotiling.

**Example (chained tilesets):**
```python
# Ocean → Beach → Grass → Forest
t1 = create_topdown_tileset('ocean water', 'sandy beach')
t2 = create_topdown_tileset('sandy beach', 'green grass',
                           lower_base_tile_id=t1.beach_base_id)
t3 = create_topdown_tileset('green grass', 'dense forest',
                           lower_base_tile_id=t2.grass_base_id)
```

**Parameters:**
- `lower_description`: str (optional) [default: annotation=NoneType required=True description="Lower terrain type (e.g., 'ocean water', 'dirt path')"]
- `upper_description`: str (optional) [default: annotation=NoneType required=True description="Upper/elevated terrain type (e.g., 'sandy beach', 'grass')"]
- `transition_size`: float (optional) [default: annotation=NoneType required=False default=0.0 description='Size of terrain transition. Often affects the height difference between terrains (0.0, 0.25, or 0.5)'] - 0=sharp edge, 0.25=medium blend, 0.5=wide transition
- `transition_description`: Optional (optional) [default: annotation=NoneType required=False default=None description="Blending between terrains (required if transition_size > 0, e.g. 'wet sand with foam')"]
- `tile_size`: Dict (optional) [default: annotation=NoneType required=False default={'width': 16, 'height': 16} description='Tile dimensions (16 or 32 pixels)']
- `outline`: Optional (optional) [default: annotation=NoneType required=False default=None description='Outline style']
- `shading`: Optional (optional) [default: annotation=NoneType required=False default=None description='Shading style']
- `detail`: Optional (optional) [default: annotation=NoneType required=False default=None description='Detail level']
- `view`: Literal (optional) [default: annotation=NoneType required=False default='high top-down' description='Camera angle'] - 'high top-down' for RTS, 'low top-down' for RPG
- `tile_strength`: float (optional) [default: annotation=NoneType required=False default=1.0 description='Pattern consistency' metadata=[Ge(ge=0.1), Le(le=2.0)]]
- `lower_base_tile_id`: Optional (optional) [default: annotation=NoneType required=False default=None description='ID of existing tile to use as lower terrain reference. Use to create connected tilesets'] - Use base_tile_id from previous tileset for continuity
- `upper_base_tile_id`: Optional (optional) [default: annotation=NoneType required=False default=None description='ID of existing tile to use as upper terrain reference. Use to create connected tilesets']
- `tileset_adherence`: float (optional) [default: annotation=NoneType required=False default=100.0 description='Structure strictness and adherence to reference image' metadata=[Ge(ge=0.0), Le(le=500.0)]]
- `tileset_adherence_freedom`: float (optional) [default: annotation=NoneType required=False default=500.0 description='Structure flexibility, higher values means more flexibility' metadata=[Ge(ge=0.0), Le(le=900.0)]]
- `text_guidance_scale`: float (optional) [default: annotation=NoneType required=False default=8.0 description='Prompt adherence strength' metadata=[Ge(ge=1.0), Le(le=20.0)]]

#### `get_topdown_tileset`
Retrieve a topdown tileset by ID.

**Parameters:**
- `tileset_id`: str (optional) [default: annotation=NoneType required=True description='The UUID of the topdown tileset to retrieve']

#### `list_topdown_tilesets`
List all tilesets created by the authenticated user.

**Parameters:**
- `limit`: int (optional) [default: annotation=NoneType required=False default=10 description='Maximum number of tilesets to return' metadata=[Ge(ge=1), Le(le=50)]]
- `offset`: int (optional) [default: annotation=NoneType required=False default=0 description='Number of tilesets to skip' metadata=[Ge(ge=0)]]

#### `delete_topdown_tileset`
Delete a tileset by ID.
    
    Args:
        tileset_id: The UUID of the tileset to delete
        
    Returns:
        Success or error message

**Parameters:**
- `tileset_id`: str (optional) [default: annotation=NoneType required=True description='The UUID of the tileset to delete']

### Sidescroller Tileset Tools

**💡 2D Platformer Tips:**
- Designed for side-view perspective (not top-down)
- Creates 16 tiles with transparent backgrounds
- Platform tiles have flat surfaces for gameplay
- Use `transition_description` for decorative top layers
- Chain tilesets using `base_tile_id` for consistency

#### `create_sidescroller_tileset`
Generate a sidescroller tileset for 2D platformer games with side-view perspective.

**Example (platform variety):**
```python
# Stone → Wood → Metal platforms
stone = create_sidescroller_tileset(
    lower_description='stone brick',
    transition_description='moss and vines'
)
wood = create_sidescroller_tileset(
    lower_description='wooden planks',
    transition_description='grass',
    base_tile_id=stone.base_tile_id
)
```

**Parameters:**
- `lower_description`: str (optional) [default: annotation=NoneType required=True description="Platform/center material (e.g., 'stone brick', 'wooden planks', 'metal grating')"] - Platform material (stone, wood, metal, ice, etc.)
- `transition_description`: str (optional) [default: annotation=NoneType required=True description="Platform surface/top layer (e.g., 'grass', 'snow cover', 'moss')"] - Top decoration (grass, snow, moss, rust, etc.)
- `transition_size`: float (optional) [default: annotation=NoneType required=False default=0.0 description='Size of terrain transition. Controls how much of the surface layer appears (0.0 = no surface layer, 0.25 = light surface layer, 0.5 = heavy surface layer)'] - 0=no top layer, 0.25=light decoration, 0.5=heavy coverage
- `tile_size`: Dict (optional) [default: annotation=NoneType required=False default={'width': 16, 'height': 16} description='Tile dimensions (16 or 32 pixels)']
- `outline`: Optional (optional) [default: annotation=NoneType required=False default=None description='Outline style']
- `shading`: Optional (optional) [default: annotation=NoneType required=False default=None description='Shading style']
- `detail`: Optional (optional) [default: annotation=NoneType required=False default=None description='Detail level']
- `tile_strength`: float (optional) [default: annotation=NoneType required=False default=1.0 description='Pattern consistency' metadata=[Ge(ge=0.1), Le(le=2.0)]]
- `base_tile_id`: Optional (optional) [default: annotation=NoneType required=False default=None description='ID of existing tile to use as reference. Use to create connected tilesets'] - From previous tileset for visual consistency
- `tileset_adherence`: float (optional) [default: annotation=NoneType required=False default=100.0 description='Structure strictness and adherence to reference image' metadata=[Ge(ge=0.0), Le(le=500.0)]]
- `tileset_adherence_freedom`: float (optional) [default: annotation=NoneType required=False default=500.0 description='Structure flexibility, higher values means more flexibility' metadata=[Ge(ge=0.0), Le(le=900.0)]]
- `text_guidance_scale`: float (optional) [default: annotation=NoneType required=False default=8.0 description='Prompt adherence strength' metadata=[Ge(ge=1.0), Le(le=20.0)]]
- `seed`: Optional (optional) [default: annotation=NoneType required=False default=None description='Seed for reproducible generation']

#### `get_sidescroller_tileset`
Get a sidescroller tileset by ID, including generation status and download information.

**Parameters:**
- `tileset_id`: str (optional) [default: annotation=NoneType required=True description='ID of the sidescroller tileset to retrieve']
- `include_example_map`: bool (optional) [default: annotation=NoneType required=False default=True description='Include an example 2D platformer level using the tileset'] - Shows how tiles work in a platformer level

#### `list_sidescroller_tilesets`
List all sidescroller tilesets created by the authenticated user.

**Parameters:**
- `limit`: int (optional) [default: annotation=NoneType required=False default=20 description='Maximum number of tilesets to return' metadata=[Ge(ge=1), Le(le=100)]]
- `offset`: int (optional) [default: annotation=NoneType required=False default=0 description='Number of tilesets to skip (for pagination)' metadata=[Ge(ge=0)]]

#### `delete_sidescroller_tileset`
Delete a sidescroller tileset by ID.
    
    Args:
        tileset_id: The UUID of the sidescroller tileset to delete
        
    Returns:
        Success or error message

**Parameters:**
- `tileset_id`: str (optional) [default: annotation=NoneType required=True description='The UUID of the sidescroller tileset to delete']

### Isometric Tile Tools

**💡 Isometric Design Tips:**
- Creates individual 3D-looking tiles for game assets
- Sizes above 24px produce better quality (32px recommended)
- `tile_shape` controls thickness: thin (~10%), thick (~25%), block (~50%)
- Perfect for blocks, items, terrain pieces, buildings
- Use consistent settings across tiles for cohesive look

#### `create_isometric_tile`
Create an isometric tile with pixel art style.

**Examples:**
```python
# Terrain tiles
grass = create_isometric_tile('grass on top of dirt', size=32)
stone = create_isometric_tile('stone brick wall with moss', size=32)

# Game objects
chest = create_isometric_tile(
    description='wooden treasure chest with gold trim',
    tile_shape='block',  # Full height for objects
    detail='highly detailed'
)
```

**Parameters:**
- `description`: str (optional) [default: annotation=NoneType required=True description="Text description of the tile (e.g., 'grass on top of dirt')"]
- `size`: int (optional) [default: annotation=NoneType required=False default=32 description='Tile canvas size in pixels (16-64). Sizes above 24px often produce better quality results.' metadata=[Ge(ge=16), Le(le=64)]] - 32px recommended for best quality
- `tile_shape`: Literal (optional) [default: annotation=NoneType required=False default='block' description='Tile thickness. Thicker tiles allow more height variation in game maps. thin tile: ~10% canvas height, thick tile: ~25% height, block: ~50% height.'] - thin (floors), thick (platforms), block (cubes/objects)
- `outline`: Optional (optional) [default: annotation=NoneType required=False default='lineless' description='Outline style (weakly guiding).'] - 'lineless' for modern look, 'single color' for retro
- `shading`: Optional (optional) [default: annotation=NoneType required=False default='basic shading' description='Shading complexity (weakly guiding).']
- `detail`: Optional (optional) [default: annotation=NoneType required=False default='medium detail' description='Detail level (weakly guiding).'] - Higher detail works better with larger sizes
- `text_guidance_scale`: float (optional) [default: annotation=NoneType required=False default=8.0 description='How closely to follow the text description (1.0-20.0)' metadata=[Ge(ge=1.0), Le(le=20.0)]] - Higher values follow description more closely
- `seed`: Optional (optional) [default: annotation=NoneType required=False default=None description='Seed for reproducible generation' metadata=[Ge(ge=0)]] - Use same seed for consistent style across tiles

#### `get_isometric_tile`
Retrieve an isometric tile by ID. Returns tile data if completed, or status information if still processing.
    
    The tile will include:
    - Base64 PNG image data
    - Metadata about generation parameters
    - Download URL for the tile image
    
    Check the 'status' field:
    - 'completed': Tile is ready with full data
    - 'processing': Still generating (check 'eta_seconds')
    - 'failed': Generation failed (see 'error' message)
    - 'not_found': Invalid tile ID

**Parameters:**
- `tile_id`: str (optional) [default: annotation=NoneType required=True description='The UUID of the isometric tile to retrieve']

#### `list_isometric_tiles`
List all your created isometric tiles.
    
    Returns a paginated list of tiles with basic information.
    Use get_isometric_tile for detailed information about a specific tile.
    
    Tiles are sorted by creation date (newest first).

**Parameters:**
- `limit`: int (optional) [default: annotation=NoneType required=False default=10 description='Maximum number of tiles to return' metadata=[Ge(ge=1), Le(le=50)]]
- `offset`: int (optional) [default: annotation=NoneType required=False default=0 description='Number of tiles to skip' metadata=[Ge(ge=0)]]

#### `delete_isometric_tile`
Delete an isometric tile by ID. Only the owner can delete their own tiles.
    
    This action is permanent and cannot be undone.

**Parameters:**
- `tile_id`: str (optional) [default: annotation=NoneType required=True description='The UUID of the isometric tile to delete']

## Available Resources

MCP also provides documentation resources:

- `pixellab://docs/python/sidescroller-tilesets`
  Quick Python implementation guide for PixelLab sidescroller tilesets
- `pixellab://docs/godot/sidescroller-tilesets`
  Complete Godot 4.x sidescroller tileset implementation guide with PixelLab MCP integration and headless GDScript converter
- `pixellab://docs/unity/isometric-tilemaps-2d`
  Complete Unity 2D isometric tilemap implementation guide with elevation support
- `pixellab://docs/godot/isometric-tiles`
  Complete Godot 4.x isometric tiles guide with PixelLab MCP integration and proper TileSet configuration
- `pixellab://docs/godot/wang-tilesets`
  Complete Godot 4.x Wang tileset implementation guide with PixelLab MCP integration and headless GDScript converter
- `pixellab://docs/python/wang-tilesets`
  Quick Python implementation guide for PixelLab Wang tilesets
- `pixellab://docs/overview`
  Complete PixelLab platform overview including all interfaces,
MCP tools, and integration methods.

## Tool Response Format

All tools return status indicators:
- ✅ Success - Operation completed
- ⏳ Processing - Background job running
- ❌ Error - Operation failed

## Background Jobs

Creation tools return immediately with job IDs.
Use the corresponding `get_*` tool to check status.

## Support & Resources

- Setup Guide: https://pixellab.ai/vibe-coding
- Discord Community: https://discord.gg/pBeyTBF8T7
- API v2 Documentation: https://api.pixellab.ai/v2/llms.txt

## About Vibe Coding

Vibe Coding transforms game development by enabling AI assistants to generate production-ready pixel art assets on-demand while writing game code. Build complete games faster with AI as your art department and coding partner.

---
*Generated: 2025-10-12 01:00 - This documentation is auto-generated from FastMCP tool definitions.*