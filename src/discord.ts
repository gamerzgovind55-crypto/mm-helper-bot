import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  MessageFlags,
  SlashCommandBuilder,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Guild,
} from "discord.js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { error, info, warn } from "./logger.js";

const token = process.env.TOKEN;
const embedPermissionRoleId =
  process.env.EMBED_PERMISSION_ROLE_ID ?? "1503246306372620358";
const giveawayRoleId =
  process.env.GIVEAWAY_ROLE_ID ?? "1505419386914209842";
const updatesRoleId = process.env.UPDATES_ROLE_ID ?? "1505419388478816399";
const blacklistRoleId =
  process.env.BLACKLIST_ROLE_ID ?? "1505419387862253648";
const guildId = process.env.GUILD_ID?.trim() || null;
const dataDirectory = path.resolve(process.env.DATA_DIR ?? "./data");
const footerSettingsPath = path.join(dataDirectory, "footer-settings.json");

const roleByButtonId: Record<string, string> = {
  "g2g-role-giveaway": giveawayRoleId,
  "g2g-role-updates": updatesRoleId,
  "g2g-role-blacklist": blacklistRoleId,
};

const roleNameByButtonId: Record<string, string> = {
  "g2g-role-giveaway": "Giveaways Ping",
  "g2g-role-updates": "Updates Ping",
  "g2g-role-blacklist": "Blacklists Ping",
};

const defaultFooterIcon =
  "https://cdn.discordapp.com/attachments/1530509015090597898/1534058177220317194/1531922666561339432.png?ex=6a72be82&is=6a716d02&hm=57bac375ce52c5b6d00309e0a63586234512ebb1f497cc0cc7aada9ab5b9ac63&";

type FooterSettings = {
  text: string;
  iconUrl: string;
};

const defaultFooterSettings: FooterSettings = {
  text: "Powered By G2G™ Helper Bot",
  iconUrl: defaultFooterIcon,
};

let footerSettings: FooterSettings = { ...defaultFooterSettings };

function footer(): { text: string; icon_url: string } {
  const timestamp = new Date().toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

  return {
    text: `${footerSettings.text} | Today at ${timestamp}`,
    icon_url: footerSettings.iconUrl,
  };
}

const embedCommand = new SlashCommandBuilder()
  .setName("embed")
  .setDescription("Send a custom G2G embed to a channel")
  .addStringOption((option) =>
    option.setName("title").setDescription("The embed title").setRequired(true),
  )
  .addStringOption((option) =>
    option
      .setName("description")
      .setDescription("The embed description")
      .setRequired(true),
  )
  .addChannelOption((option) =>
    option
      .setName("channel")
      .setDescription("The channel where the embed should be sent")
      .setRequired(true),
  )
  .addStringOption((option) =>
    option
      .setName("colour")
      .setDescription("A hex color such as #ED4245")
      .setRequired(false),
  )
  .addStringOption((option) =>
    option
      .setName("banner")
      .setDescription("Optional image URL for the embed banner")
      .setRequired(false),
  )
  .addStringOption((option) =>
    option
      .setName("button")
      .setDescription("Optional URL for a link button")
      .setRequired(false),
  )
  .addStringOption((option) =>
    option
      .setName("button_name")
      .setDescription("Optional visible name for the link button")
      .setRequired(false),
  )
  .addStringOption((option) =>
    option
      .setName("emoji")
      .setDescription("Optional emoji shown before the button name")
      .setRequired(false),
  );

const massDmCommand = new SlashCommandBuilder()
  .setName("massdm")
  .setDescription("Mass DM all human members with a selected role (Owner only)")
  .addRoleOption((option) =>
    option
      .setName("role")
      .setDescription("The role whose members should receive the message")
      .setRequired(true),
  )
  .addStringOption((option) =>
    option.setName("message").setDescription("The message to send").setRequired(true),
  );

const footerSetCommand = new SlashCommandBuilder()
  .setName("footerset")
  .setDescription("Set the footer used by future /embed messages")
  .addStringOption((option) =>
    option
      .setName("image")
      .setDescription("Footer icon image URL")
      .setRequired(true),
  )
  .addStringOption((option) =>
    option
      .setName("text")
      .setDescription("Footer text before the automatic timestamp")
      .setRequired(true),
  );

const commands = [embedCommand, massDmCommand, footerSetCommand];

function parseColor(value: string | null): number {
  if (!value) return 0xed4245;
  const normalized = value.trim().replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(normalized)) {
    throw new Error("Colour must be a six-digit hex value such as #ED4245.");
  }
  return Number.parseInt(normalized, 16);
}

function parseUrl(value: string | null, label: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) throw new Error();
    return url.toString();
  } catch {
    throw new Error(`${label} must be a valid http or https URL.`);
  }
}

async function hasStaffRole(interaction: ChatInputCommandInteraction): Promise<boolean> {
  if (!interaction.inGuild() || !interaction.guild) return false;
  const member = await interaction.guild.members.fetch(interaction.user.id);
  return member.roles.cache.has(embedPermissionRoleId);
}

async function handleEmbed(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.inGuild() || !interaction.guild) {
    await interaction.reply({ content: "This command can only be used in a server.", flags: MessageFlags.Ephemeral });
    return;
  }

  if (!(await hasStaffRole(interaction))) {
    await interaction.reply({ content: "No permission.", flags: MessageFlags.Ephemeral });
    return;
  }

  try {
    const targetChannel = interaction.options.getChannel("channel", true);
    if (!("send" in targetChannel) || typeof targetChannel.send !== "function") {
      throw new Error("The selected channel cannot receive messages.");
    }

    const title = interaction.options.getString("title", true);
    const description = interaction.options.getString("description", true);
    const banner = parseUrl(interaction.options.getString("banner"), "Banner");
    const buttonUrl = parseUrl(interaction.options.getString("button"), "Button");
    const buttonName =
      interaction.options.getString("button_name")?.trim() || "Open Link";
    const emoji = interaction.options.getString("emoji")?.trim() || null;

    if (buttonName.length > 80) throw new Error("Button name must be 80 characters or fewer.");
    if (emoji && [...emoji].length > 32) throw new Error("Emoji must be 32 characters or fewer.");

    const embed = new EmbedBuilder()
      .setTitle(title)
      .setDescription(description)
      .setColor(parseColor(interaction.options.getString("colour")))
      .setFooter({ text: footer().text, iconURL: footer().icon_url });

    if (banner) embed.setImage(banner);

    const linkButton = new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel(buttonName)
      .setURL(buttonUrl ?? "https://discord.com");

    if (emoji && buttonUrl) {
      linkButton.setEmoji({ name: emoji });
    }

    const message = {
      embeds: [embed],
      ...(buttonUrl
        ? {
            components: [
              new ActionRowBuilder<ButtonBuilder>().addComponents(
                linkButton,
              ),
            ],
          }
        : {}),
    };

    await targetChannel.send(message);
    await interaction.reply({
      content: `Embed sent to <#${targetChannel.id}>.`,
      flags: MessageFlags.Ephemeral,
    });
  } catch (cause) {
    await interaction.reply({
      content: cause instanceof Error ? cause.message : "Unable to create the embed.",
      flags: MessageFlags.Ephemeral,
    });
  }
}

async function handleMassDm(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.inGuild() || !interaction.guild) {
    await interaction.reply({ content: "This command can only be used in a server.", flags: MessageFlags.Ephemeral });
    return;
  }

  if (interaction.guild.ownerId !== interaction.user.id) {
    await interaction.reply({ content: "No permission.", flags: MessageFlags.Ephemeral });
    return;
  }

  const messageText = interaction.options.getString("message", true).trim();
  if (!messageText || messageText.length > 2000) {
    await interaction.reply({ content: "Message must be between 1 and 2,000 characters.", flags: MessageFlags.Ephemeral });
    return;
  }

  const role = interaction.options.getRole("role", true);
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    await interaction.guild.members.fetch();
    const recipients = interaction.guild.members.cache.filter(
      (member) => member.roles.cache.has(role.id) && !member.user.bot,
    );
    let sent = 0;
    let failed = 0;

    for (const member of recipients.values()) {
      try {
        await member.send(messageText);
        sent++;
      } catch (cause) {
        failed++;
        warn(`Unable to DM member ${member.id}: ${cause instanceof Error ? cause.message : "unknown error"}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }

    await interaction.editReply(
      `Mass DM complete for **${role.name}**.\nMatched: **${recipients.size}**\nSent: **${sent}**\nFailed: **${failed}**`,
    );
  } catch (cause) {
    error("Mass DM failed.", cause);
    await interaction.editReply("Mass DM could not access the server member list. Confirm Server Members Intent is enabled.");
  }
}

async function loadFooterSettings(): Promise<void> {
  try {
    const parsed: unknown = JSON.parse(await readFile(footerSettingsPath, "utf8"));
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      typeof (parsed as { text?: unknown }).text !== "string" ||
      typeof (parsed as { iconUrl?: unknown }).iconUrl !== "string"
    ) {
      throw new Error("Invalid footer settings.");
    }
    footerSettings = {
      text: (parsed as { text: string }).text,
      iconUrl: (parsed as { iconUrl: string }).iconUrl,
    };
  } catch (cause) {
    if ((cause as { code?: string }).code !== "ENOENT") warn("Using default footer settings.");
  }
}

async function handleFooterSet(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.inGuild() || !interaction.guild) {
    await interaction.reply({ content: "This command can only be used in a server.", flags: MessageFlags.Ephemeral });
    return;
  }
  if (!(await hasStaffRole(interaction))) {
    await interaction.reply({ content: "No permission.", flags: MessageFlags.Ephemeral });
    return;
  }

  try {
    const text = interaction.options.getString("text", true).trim();
    const iconUrl = parseUrl(interaction.options.getString("image", true), "Footer image");
    if (!text || !iconUrl) throw new Error("Footer text and image are required.");
    footerSettings = { text, iconUrl };
    await mkdir(dataDirectory, { recursive: true });
    await writeFile(footerSettingsPath, `${JSON.stringify(footerSettings, null, 2)}\n`, "utf8");
    await interaction.reply({
      content: "Footer updated. Future /embed messages will append `| Today at {timestamp}` automatically.",
      flags: MessageFlags.Ephemeral,
    });
  } catch (cause) {
    await interaction.reply({
      content: cause instanceof Error ? cause.message : "Unable to update the footer.",
      flags: MessageFlags.Ephemeral,
    });
  }
}

async function registerCommands(guild: Guild): Promise<void> {
  const existing = await guild.commands.fetch();
  for (const builder of commands) {
    const data = builder.toJSON();
    const current = existing.find((command) => command.name === data.name);
    if (current) {
      await current.edit({
        name: data.name,
        description: data.description,
        options: data.options as never,
      });
    } else {
      await guild.commands.create(data);
    }
  }
}

async function toggleRole(interaction: ButtonInteraction): Promise<void> {
  const roleId = roleByButtonId[interaction.customId];
  const roleName = roleNameByButtonId[interaction.customId];
  if (!roleId || !roleName || !interaction.inGuild() || !interaction.guild) {
    await interaction.reply({ content: "This role button is unavailable here.", flags: MessageFlags.Ephemeral });
    return;
  }

  try {
    const member = await interaction.guild.members.fetch(interaction.user.id);
    if (member.roles.cache.has(roleId)) {
      await member.roles.remove(roleId);
      await interaction.reply({ content: `Removed the role ${roleName}.`, flags: MessageFlags.Ephemeral });
    } else {
      await member.roles.add(roleId);
      await interaction.reply({ content: `Added the role ${roleName}.`, flags: MessageFlags.Ephemeral });
    }
  } catch (cause) {
    error("Unable to toggle Discord role.", cause);
    await interaction.reply({
      content: "I couldn't update that role. Please check the bot's role permissions.",
      flags: MessageFlags.Ephemeral,
    });
  }
}

export async function startDiscordBot(): Promise<void> {
  if (!token) throw new Error("TOKEN is required.");

  await loadFooterSettings();
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
  });

  client.once(Events.ClientReady, (readyClient) => {
    info(`Discord bot is ready as ${readyClient.user.tag}.`);
    const guilds = guildId
      ? [readyClient.guilds.cache.get(guildId)].filter((guild): guild is Guild => Boolean(guild))
      : Array.from(readyClient.guilds.cache.values());
    void Promise.all(guilds.map(registerCommands)).catch((cause) => error("Command registration failed.", cause));
  });

  client.on(Events.InteractionCreate, (interaction) => {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "embed") void handleEmbed(interaction);
      else if (interaction.commandName === "massdm") void handleMassDm(interaction);
      else if (interaction.commandName === "footerset") void handleFooterSet(interaction);
    } else if (interaction.isButton() && interaction.customId.startsWith("g2g-role-")) {
      void toggleRole(interaction);
    }
  });

  client.on(Events.Error, (cause) => error("Discord client error.", cause));
  await client.login(token);
                   }
